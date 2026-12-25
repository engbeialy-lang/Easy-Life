
"use strict";

// =============================================
// EASY LIFE - NEW LOCAL VERSION
// No AI API / No Backend / No Image OCR
// =============================================

let currentLang = "ar";
let fontSize = 17;
let recognition = null;
let hearingActive = false;
let hearingTimer = null;

// =============================================
// TRANSLATIONS
// =============================================

const translations = {
    ar: {
        tag: "التكنولوجيا للجميع",
        welcome: "مرحباً بك في EASY LIFE",
        subtitle: "أدوات تساعدك على التواصل والاستقلالية في حياتك اليومية.",
        servicesTitle: "خدماتنا",
        visionTitle: "مساعدة البصر",
        visionDesc: "اكتب النصوص واستمع إليها صوتياً.",
        hearingTitle: "مساعدة السمع",
        hearingDesc: "حوّل الكلام المنطوق إلى نص مكتوب.",
        mobilityTitle: "مساعدة الحركة",
        mobilityDesc: "تحكم في التطبيق باستخدام صوتك.",
        communicationTitle: "التواصل",
        communicationDesc: "عبارات جاهزة لتسهيل التواصل.",
        start: "ابدأ الآن",
        language: "English",
        visionTool: "مساعد البصر",
        hearingTool: "مساعد السمع",
        mobilityTool: "مساعد الحركة",
        communicationTool: "عبارات التواصل",
        placeholder: "اكتب النص الذي تريد قراءته...",
        read: "اقرأ النص",
        stop: "إيقاف الصوت",
        empty: "اكتب نصاً أولاً.",
        startListening: "ابدأ الاستماع",
        stopListening: "إيقاف الاستماع",
        waiting: "اضغط على بدء الاستماع.",
        listening: "جاري الاستماع...",
        notSupported: "المتصفح لا يدعم التعرف على الصوت.",
        denied: "يرجى السماح باستخدام الميكروفون.",
        network: "تعذر الاتصال بخدمة التعرف على الكلام. قد تحتاج إلى الإنترنت.",
        hearingStopped: "تم إيقاف الاستماع.",
        commands: "قل: افتح التواصل، افتح مساعدة البصر، أو الرئيسية.",
        help: "أحتاج إلى المساعدة",
        water: "أريد ماء",
        thanks: "شكراً لك",
        bathroom: "أين دورة المياه؟",
        yes: "نعم",
        no: "لا",
        hungry: "أريد الطعام",
        pain: "أشعر بالألم",
        footer: "التكنولوجيا للجميع"
    },

    en: {
        tag: "TECHNOLOGY FOR EVERYONE",
        welcome: "Welcome to EASY LIFE",
        subtitle: "Tools that support communication and independence in daily life.",
        servicesTitle: "Our Services",
        visionTitle: "Vision Assistance",
        visionDesc: "Write text and listen to it.",
        hearingTitle: "Hearing Assistance",
        hearingDesc: "Convert spoken words into written text.",
        mobilityTitle: "Mobility Assistance",
        mobilityDesc: "Control the app using your voice.",
        communicationTitle: "Communication",
        communicationDesc: "Ready-made phrases for easier communication.",
        start: "Get Started",
        language: "العربية",
        visionTool: "Vision Assistant",
        hearingTool: "Hearing Assistant",
        mobilityTool: "Mobility Assistant",
        communicationTool: "Communication Phrases",
        placeholder: "Write the text you want to hear...",
        read: "Read Text",
        stop: "Stop Speech",
        empty: "Please enter some text first.",
        startListening: "Start Listening",
        stopListening: "Stop Listening",
        waiting: "Press Start Listening.",
        listening: "Listening...",
        notSupported: "Speech recognition is not supported.",
        denied: "Please allow microphone access.",
        network: "Speech recognition network error. Internet may be required.",
        hearingStopped: "Listening stopped.",
        commands: "Say: Open communication, open vision, or home.",
        help: "I need help",
        water: "I want water",
        thanks: "Thank you",
        bathroom: "Where is the bathroom?",
        yes: "Yes",
        no: "No",
        hungry: "I want food",
        pain: "I am in pain",
        footer: "Technology for Everyone"
    }
};

const $ = id => document.getElementById(id);
const t = key => translations[currentLang][key] || key;


// =============================================
// SPEECH SYNTHESIS
// =============================================

function stopSpeech() {
    if ("speechSynthesis" in window) {
        speechSynthesis.cancel();
    }
}

function speak(text) {
    const value = String(text || "").trim();

    if (!value) {
        alert(t("empty"));
        return;
    }

    if (!("speechSynthesis" in window)) {
        alert("Speech synthesis is not supported.");
        return;
    }

    stopSpeech();

    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = currentLang === "ar" ? "ar-SA" : "en-US";
    utterance.rate = 0.9;
    utterance.pitch = 1;

    const voices = speechSynthesis.getVoices();
    const prefix = currentLang === "ar" ? "ar" : "en";

    const voice = voices.find(v =>
        v.lang.toLowerCase().startsWith(prefix)
    );

    if (voice) utterance.voice = voice;

    speechSynthesis.speak(utterance);
}


// =============================================
// STOP RECOGNITION
// =============================================

function stopRecognition() {
    hearingActive = false;

    clearTimeout(hearingTimer);
    hearingTimer = null;

    const instance = recognition;
    recognition = null;

    if (instance) {
        instance.onstart = null;
        instance.onresult = null;
        instance.onerror = null;
        instance.onend = null;

        try {
            instance.stop();
        } catch (error) {
            console.warn(error);
        }
    }
}


// =============================================
// LANGUAGE
// =============================================

function updateLanguage() {
    const fields = {
        tag: "tag",
        welcome: "welcome",
        subtitle: "subtitle",
        servicesTitle: "servicesTitle",
        visionTitle: "visionTitle",
        visionDesc: "visionDesc",
        hearingTitle: "hearingTitle",
        hearingDesc: "hearingDesc",
        mobilityTitle: "mobilityTitle",
        mobilityDesc: "mobilityDesc",
        communicationTitle: "communicationTitle",
        communicationDesc: "communicationDesc",
        footerText: "footer"
    };

    Object.entries(fields).forEach(([id, key]) => {
        if ($(id)) $(id).textContent = t(key);
    });

    $("languageBtn").textContent = t("language");

    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

    document.querySelectorAll(".service-btn").forEach(btn => {
        btn.textContent = t("start");
    });

    $("heroStart").textContent = t("start");
}


// =============================================
// LANGUAGE BUTTON
// =============================================

$("languageBtn").addEventListener("click", () => {
    stopRecognition();
    stopSpeech();

    currentLang = currentLang === "ar" ? "en" : "ar";

    updateLanguage();

    const active = $("toolContent").dataset.activeTool;

    if (active) showTool(active);
});


// =============================================
// ACCESSIBILITY
// =============================================

$("contrastBtn").addEventListener("click", () => {
    document.body.classList.toggle("high-contrast");
});

$("increaseFont").addEventListener("click", () => {
    fontSize = Math.min(fontSize + 2, 29);
    document.body.style.fontSize = fontSize + "px";
});

$("decreaseFont").addEventListener("click", () => {
    fontSize = Math.max(fontSize - 2, 13);
    document.body.style.fontSize = fontSize + "px";
});

$("resetFont").addEventListener("click", () => {
    fontSize = 17;
    document.body.style.fontSize = "17px";
});


// =============================================
// BUTTON HELPER
// =============================================

function makeButton(text, callback) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", callback);
    return button;
}

function makeStatus(id) {
    const status = document.createElement("div");
    status.id = id;
    status.className = "status";
    status.setAttribute("aria-live", "polite");
    return status;
}


// =============================================
// SHOW TOOL
// =============================================

function showTool(tool) {
    stopRecognition();
    stopSpeech();

    const panel = $("toolPanel");
    const title = $("toolTitle");
    const content = $("toolContent");

    content.replaceChildren();
    content.dataset.activeTool = tool;
    panel.hidden = false;

    if (tool === "vision") {
        title.textContent = t("visionTool");

        const area = document.createElement("textarea");
        area.id = "visionText";
        area.placeholder = t("placeholder");
        area.setAttribute("aria-label", t("placeholder"));

        const buttons = document.createElement("div");
        buttons.className = "tool-buttons";

        buttons.append(
            makeButton(t("read"), () => speak(area.value)),
            makeButton(t("stop"), stopSpeech)
        );

        content.append(area, buttons);
    }

    if (tool === "hearing") {
        title.textContent = t("hearingTool");

        const status = makeStatus("hearingStatus");
        status.textContent = t("waiting");

        const output = document.createElement("div");
        output.id = "hearingResult";
        output.className = "result";
        output.setAttribute("aria-live", "polite");

        const buttons = document.createElement("div");
        buttons.className = "tool-buttons";

        buttons.append(
            makeButton(t("startListening"), startHearing),
            makeButton(t("stopListening"), stopHearing),
            makeButton(t("stop"), () => {
                stopSpeech();
            })
        );

        content.append(buttons, status, output);
    }

    if (tool === "mobility") {
        title.textContent = t("mobilityTool");

        const description = document.createElement("p");
        description.textContent = t("commands");

        const status = makeStatus("mobilityStatus");
        status.textContent = t("waiting");

        const buttons = document.createElement("div");
        buttons.className = "tool-buttons";

        buttons.append(
            makeButton(t("startListening"), startMobility),
            makeButton(t("stopListening"), stopRecognition)
        );

        content.append(description, buttons, status);
    }

    if (tool === "communication") {
        title.textContent = t("communicationTool");

        const grid = document.createElement("div");
        grid.className = "phrase-grid";

        [
            "help", "water", "thanks", "bathroom",
            "yes", "no", "hungry", "pain"
        ].forEach(key => {
            grid.appendChild(
                makeButton(t(key), () => speak(t(key)))
            );
        });

        content.appendChild(grid);
    }

    panel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


// =============================================
// HEARING ASSISTANCE
// =============================================

function getSpeechRecognition() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) return null;

    const instance = new SpeechRecognition();

    instance.lang = currentLang === "ar" ? "ar-SA" : "en-US";
    instance.continuous = true;
    instance.interimResults = true;
    instance.maxAlternatives = 1;

    return instance;
}

function startHearing() {
    stopRecognition();

    const status = $("hearingStatus");
    const output = $("hearingResult");

    if (!status || !output) return;

    hearingActive = true;
    output.textContent = "";
    status.textContent = t("listening");

    runHearing();
}

function runHearing() {
    if (!hearingActive || recognition) return;

    const instance = getSpeechRecognition();

    if (!instance) {
        hearingActive = false;
        $("hearingStatus").textContent = t("notSupported");
        return;
    }

    recognition = instance;

    instance.onresult = event => {
        if (recognition !== instance) return;

        let transcript = "";

        for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript + " ";
        }

        $("hearingResult").textContent = transcript.trim();
    };

    instance.onerror = event => {
        if (recognition !== instance) return;

        console.error("Hearing error:", event.error);

        if (event.error === "not-allowed" ||
            event.error === "service-not-allowed") {
            hearingActive = false;
            $("hearingStatus").textContent = t("denied");
        } else if (event.error === "network") {
            hearingActive = false;
            $("hearingStatus").textContent = t("network");
        }
    };

    instance.onend = () => {
        if (recognition !== instance) return;

        recognition = null;

        if (hearingActive) {
            clearTimeout(hearingTimer);
            hearingTimer = setTimeout(runHearing, 500);
        }
    };

    try {
        instance.start();
    } catch (error) {
        recognition = null;
        hearingActive = false;
        $("hearingStatus").textContent = t("notSupported");
        console.error(error);
    }
}

function stopHearing() {
    stopRecognition();

    if ($("hearingStatus")) {
        $("hearingStatus").textContent = t("hearingStopped");
    }
}


// =============================================
// MOBILITY VOICE COMMANDS
// =============================================

function startMobility() {
    stopRecognition();

    const instance = getSpeechRecognition();

    if (!instance) {
        alert(t("notSupported"));
        return;
    }

    recognition = instance;

    $("mobilityStatus").textContent = t("listening");

    instance.onresult = event => {
        if (recognition !== instance) return;

        const text = event.results[event.results.length - 1][0]
            .transcript.toLowerCase().trim();

        $("mobilityStatus").textContent = text;

        if (
            text.includes("توقف") ||
            text.includes("stop")
        ) {
            stopRecognition();
            return;
        }

        if (
            text.includes("التواصل") ||
            text.includes("communication")
        ) {
            showTool("communication");
        } else if (
            text.includes("البصر") ||
            text.includes("vision")
        ) {
            showTool("vision");
        } else if (
            text.includes("السمع") ||
            text.includes("hearing")
        ) {
            showTool("hearing");
        } else if (
            text.includes("الرئيسية") ||
            text.includes("home")
        ) {
            closeTool();
        }
    };

    instance.onerror = event => {
        console.error("Mobility error:", event.error);
        if (recognition === instance) {
            $("mobilityStatus").textContent =
                event.error === "not-allowed" ? t("denied") : t("network");
        }
    };

    instance.onend = () => {
        if (recognition === instance) recognition = null;
    };

    try {
        instance.start();
    } catch (error) {
        recognition = null;
        console.error(error);
    }
}


// =============================================
// CLOSE TOOL
// =============================================

function closeTool() {
    stopRecognition();
    stopSpeech();

    $("toolPanel").hidden = true;
    $("toolContent").replaceChildren();
    delete $("toolContent").dataset.activeTool;

    $("servicesSection").scrollIntoView({
        behavior: "smooth"
    });
}

$("closeTool").addEventListener("click", closeTool);


// =============================================
// SERVICE BUTTONS
// =============================================

document.querySelectorAll(".service-btn").forEach(button => {
    button.addEventListener("click", () => {
        showTool(button.dataset.tool);
    });
});

$("heroStart").addEventListener("click", () => {
    $("servicesSection").scrollIntoView({
        behavior: "smooth"
    });
});


// =============================================
// INITIALIZATION
// =============================================

updateLanguage();

if ("speechSynthesis" in window) {
    speechSynthesis.getVoices();

    speechSynthesis.onvoiceschanged = () => {
        speechSynthesis.getVoices();
    };
}

console.log("EASY LIFE initialized successfully.");
console.log("Local application - No AI API.");
console.log("Image OCR removed.");
console.log("Four accessibility services enabled.");
