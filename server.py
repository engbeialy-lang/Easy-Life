
import os
import uuid
import time
import json
import base64
import threading
import urllib.request
import urllib.error

from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv


# =========================================================
# EASY LIFE - OPENAI VISION BACKEND
# Image Analysis + Image Questions + Conversation
# =========================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"), override=False)

app = Flask(__name__)
CORS(app)

app.config["MAX_CONTENT_LENGTH"] = 11 * 1024 * 1024

MODEL_NAME = os.getenv(
    "OPENAI_MODEL",
    "gpt-5.4-mini"
).strip()

OPENAI_API_URL = "https://api.openai.com/v1/responses"

api_key = os.getenv("OPENAI_API_KEY", "").strip()

if len(api_key) >= 2 and api_key[0] == api_key[-1] and api_key[0] in ("'", '"'):
    api_key = api_key[1:-1].strip()

if not api_key:
    raise RuntimeError(
        "OPENAI_API_KEY is missing. Add it to Render Environment Variables."
    )

ALLOWED_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp"
}

MAX_IMAGE_SIZE = 10 * 1024 * 1024
MAX_QUESTION_LENGTH = 1000
SESSION_TIMEOUT = 3600
MAX_SESSIONS = 20

sessions = {}
sessions_lock = threading.Lock()

print("EASY LIFE backend starting.")
print("AI service: OpenAI")
print("API key configured:", bool(api_key))
print("Model:", MODEL_NAME)


# =========================================================
# SESSION MANAGEMENT
# =========================================================

def clean_sessions():
    now = time.time()

    expired = [
        sid for sid, data in sessions.items()
        if now - data["last_used"] > SESSION_TIMEOUT
    ]

    for sid in expired:
        sessions.pop(sid, None)


def create_session(image_data, mime_type, description):

    with sessions_lock:
        clean_sessions()

        if len(sessions) >= MAX_SESSIONS:
            oldest = min(
                sessions,
                key=lambda key: sessions[key]["last_used"]
            )
            sessions.pop(oldest, None)

        session_id = str(uuid.uuid4())

        sessions[session_id] = {
            "image": image_data,
            "mime_type": mime_type,
            "description": description,
            "history": [],
            "last_used": time.time()
        }

        return session_id


def get_session(session_id):

    with sessions_lock:
        clean_sessions()

        session = sessions.get(session_id)

        if session:
            session["last_used"] = time.time()

        return session


# =========================================================
# HELPERS
# =========================================================

def get_language(value):

    return value if value in ("Arabic", "English") else "Arabic"


def json_error(message, status):

    return jsonify({
        "success": False,
        "error": message,
        "error_code": status
    }), status


def extract_openai_text(payload):

    output = payload.get("output") or []

    text_parts = []

    for item in output:

        if item.get("type") != "message":
            continue

        for content in item.get("content", []):

            if content.get("type") == "output_text":
                text_parts.append(content.get("text", ""))

    answer = "\n".join(text_parts).strip()

    if not answer:

        details = payload.get("incomplete_details") or {}

        reason = details.get("reason", "unknown")

        raise OpenAIRequestError(
            f"OpenAI returned no text. Reason: {reason}",
            502
        )

    return answer


# =========================================================
# OPENAI API REQUEST
# =========================================================

class OpenAIRequestError(Exception):

    def __init__(self, message, status_code=502):

        super().__init__(message)
        self.status_code = status_code


def generate_ai_response(image_data, mime_type, prompt):

    if not api_key:
        raise OpenAIRequestError(
            "OPENAI_API_KEY is missing.",
            500
        )

    encoded_image = base64.b64encode(
        image_data
    ).decode("ascii")

    image_url = (
        f"data:{mime_type};base64,{encoded_image}"
    )

    body = {
        "model": MODEL_NAME,
        "store": False,
        "max_output_tokens": 1200,
        "input": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "input_text",
                        "text": prompt
                    },
                    {
                        "type": "input_image",
                        "image_url": image_url,
                        "detail": "high"
                    }
                ]
            }
        ]
    }

    request_data = json.dumps(body).encode("utf-8")

    req = urllib.request.Request(
        OPENAI_API_URL,
        data=request_data,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        },
        method="POST"
    )

    try:

        with urllib.request.urlopen(req, timeout=120) as response:

            raw = response.read().decode("utf-8")

            payload = json.loads(raw) if raw else {}

            return extract_openai_text(payload)

    except urllib.error.HTTPError as error:

        raw_error = error.read().decode(
            "utf-8",
            errors="replace"
        )

        try:

            details = json.loads(raw_error)

            api_error = details.get("error", {})

            message = api_error.get(
                "message",
                "Unknown OpenAI API error."
            )

            error_type = api_error.get("type", "")

            error_code = api_error.get("code", "")

        except (ValueError, AttributeError):

            message = raw_error or str(error)
            error_type = ""
            error_code = ""

        # Never print or expose the API key.

        print("OpenAI HTTP error:", error.code)
        print("OpenAI error type:", error_type)
        print("OpenAI error code:", error_code)
        print("OpenAI error message:", message[:1200])

        if error.code == 400:

            raise OpenAIRequestError(
                "OpenAI rejected the request. Check the image and model settings.",
                400
            )

        if error.code == 401:

            raise OpenAIRequestError(
                "OpenAI authentication failed. Check OPENAI_API_KEY in Render.",
                401
            )

        if error.code == 403:

            raise OpenAIRequestError(
                "OpenAI permission denied. Check API project permissions.",
                403
            )

        if error.code == 404:

            raise OpenAIRequestError(
                f"OpenAI model '{MODEL_NAME}' is unavailable.",
                404
            )

        if error.code == 429:

            raise OpenAIRequestError(
                "OpenAI quota or rate limit reached. Check API usage and billing.",
                429
            )

        raise OpenAIRequestError(
            f"OpenAI service returned HTTP {error.code}.",
            502
        )

    except urllib.error.URLError as error:

        print("OpenAI network error:", str(error.reason)[:500])

        raise OpenAIRequestError(
            "Could not connect to OpenAI. Please try again.",
            502
        )

    except TimeoutError:

        raise OpenAIRequestError(
            "OpenAI request timed out.",
            504
        )


# =========================================================
# ERROR HANDLING
# =========================================================

def handle_error(error):

    if isinstance(error, OpenAIRequestError):

        status = error.status_code

        print(
            "EASY LIFE OpenAI error:",
            status,
            str(error)[:1000]
        )

        return jsonify({
            "success": False,
            "error": str(error),
            "error_code": status
        }), status

    print(
        "EASY LIFE unexpected error:",
        type(error).__name__,
        str(error)[:1000]
    )

    return jsonify({
        "success": False,
        "error": "Something went wrong while processing your request.",
        "error_code": 500
    }), 500


# =========================================================
# HEALTH CHECK
# =========================================================

@app.route("/health", methods=["GET"])
def health():

    return jsonify({
        "status": "online",
        "application": "EASY LIFE",
        "ai_service": "OpenAI",
        "model": MODEL_NAME,
        "openai_key_configured": bool(api_key),
        "features": [
            "Scene Description",
            "Object Recognition",
            "OCR",
            "Accessibility Assistance",
            "Image Questions",
            "Voice Questions",
            "Conversation Context",
            "Arabic and English"
        ]
    }), 200


# =========================================================
# IMAGE ANALYSIS
# =========================================================

@app.route("/analyze", methods=["POST"])
def analyze_image():

    try:

        if "image" not in request.files:

            return json_error(
                "Please upload an image.",
                400
            )

        image = request.files["image"]

        if not image.filename:

            return json_error(
                "No image selected.",
                400
            )

        if image.mimetype not in ALLOWED_TYPES:

            return json_error(
                "Unsupported image format. Use JPG, PNG or WEBP.",
                400
            )

        image_data = image.read()

        if not image_data:

            return json_error(
                "The uploaded image is empty.",
                400
            )

        if len(image_data) > MAX_IMAGE_SIZE:

            return json_error(
                "Image size must be below 10 MB.",
                400
            )

        language = get_language(
            request.form.get("language", "Arabic")
        )

        prompt = f"""
You are EASY LIFE, an accessibility assistant
helping people with visual disabilities.

Analyze the uploaded image carefully.
Respond in {language}.

PRIORITIES:

1. Describe the visible scene.
2. Identify important visible objects and their positions.
3. Read clearly visible text accurately.
4. Explain the visible surroundings.
5. Present useful information first.

ACCESSIBILITY RULES:

- Use short, simple sentences suitable for listening.
- Avoid unnecessary technical language.
- Never invent objects or details.
- Clearly mention uncertainty.
- Do not assume the photograph shows everything around the person.
- Never guarantee that a path or road is safe.
- Never provide physical movement instructions based only on a photograph.

Return the description only, without headings or Markdown.
"""

        description = generate_ai_response(
            image_data,
            image.mimetype,
            prompt
        )

        session_id = create_session(
            image_data,
            image.mimetype,
            description
        )

        return jsonify({
            "success": True,
            "description": description,
            "session_id": session_id,
            "language": language,
            "model": MODEL_NAME
        }), 200

    except Exception as error:

        return handle_error(error)


# =========================================================
# ASK QUESTIONS ABOUT THE IMAGE
# =========================================================

@app.route("/ask", methods=["POST"])
def ask_about_image():

    try:

        data = request.get_json(silent=True) or {}

        session_id = data.get("session_id", "")

        if not isinstance(session_id, str) or not session_id:

            return json_error(
                "Image session is missing. Analyze an image first.",
                400
            )

        session = get_session(session_id)

        if not session:

            return json_error(
                "Image session expired. Please upload and analyze the image again.",
                404
            )

        question = data.get("question", "")

        if not isinstance(question, str):

            return json_error(
                "Invalid question.",
                400
            )

        question = question.strip()

        if not question:

            return json_error(
                "Please enter your question.",
                400
            )

        if len(question) > MAX_QUESTION_LENGTH:

            return json_error(
                "Question is too long.",
                400
            )

        language = get_language(
            data.get("language", "Arabic")
        )

        with sessions_lock:
            history = list(session["history"][-10:])

        conversation = ""

        for item in history:

            conversation += (
                f"\nUser: {item['question']}\n"
                f"Assistant: {item['answer']}\n"
            )

        prompt = f"""
You are EASY LIFE, an accessibility assistant
for people with visual disabilities.

Answer the user's question about the image
in {language}.

ORIGINAL IMAGE DESCRIPTION:

{session['description']}

PREVIOUS CONVERSATION:

{conversation}

CURRENT USER QUESTION:

{question}

INSTRUCTIONS:

1. Answer the current question directly.
2. Use the original image as the main source of information.
3. Consider previous questions and answers.
4. Use simple, natural sentences suitable for spoken responses.
5. Give short answers when possible.
6. If an object or detail cannot be identified, say so clearly.
7. Never invent visual information.
8. Never claim that an area is safe based only on the photograph.
9. Never give instructions for crossing roads, walking through obstacles,
   or navigating physical environments using only the image.
10. Clearly distinguish visible facts from uncertain interpretations.

Return the answer only, without headings or Markdown.
"""

        answer = generate_ai_response(
            session["image"],
            session["mime_type"],
            prompt
        )

        with sessions_lock:

            current_session = sessions.get(session_id)

            if current_session:

                current_session["history"].append({
                    "question": question,
                    "answer": answer
                })

                current_session["history"] = (
                    current_session["history"][-10:]
                )

                current_session["last_used"] = time.time()

        return jsonify({
            "success": True,
            "answer": answer,
            "language": language,
            "model": MODEL_NAME
        }), 200

    except Exception as error:

        return handle_error(error)


# =========================================================
# END IMAGE CONVERSATION
# =========================================================

@app.route("/end-session", methods=["POST"])
def end_session():

    data = request.get_json(silent=True) or {}

    session_id = data.get("session_id", "")

    if isinstance(session_id, str) and session_id:

        with sessions_lock:
            sessions.pop(session_id, None)

    return jsonify({
        "success": True,
        "message": "Conversation session closed."
    }), 200


# =========================================================
# ERROR HANDLERS
# =========================================================

@app.errorhandler(413)
def file_too_large(error):

    return jsonify({
        "success": False,
        "error": "Uploaded file is too large. Maximum size is 10 MB."
    }), 413


@app.errorhandler(404)
def route_not_found(error):

    return jsonify({
        "success": False,
        "error": "API endpoint not found."
    }), 404


@app.errorhandler(500)
def internal_server_error(error):

    return jsonify({
        "success": False,
        "error": "Internal server error."
    }), 500


# =========================================================
# LOCAL SERVER
# =========================================================

if __name__ == "__main__":

    print("=" * 45)
    print("EASY LIFE BACKEND")
    print("OpenAI Vision Assistant")
    print("Image Analysis + Image Conversation")
    print("OpenAI Key Configured:", bool(api_key))
    print("Model:", MODEL_NAME)
    print("Server: http://127.0.0.1:5000")
    print("=" * 45)

    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=False
    )
