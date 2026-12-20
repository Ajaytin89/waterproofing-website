// ============================================================
// BUSINESS CONFIGURATION (Replace with your real 10-digit number)
// ============================================================
// Include country code (91 for India) without the + symbol.
// Example: if your mobile is 9876543210, write "919876543210"
const BUSINESS_PHONE = "919999999999";

// Optional: add real URLs when ready (leave empty to keep links disabled)
const GOOGLE_REVIEWS_URL = "";
const SOCIAL_URLS = {
    instagram: "",
    facebook: "",
    youtube: ""
};

// Mobile navigation drawer
const navToggle = document.getElementById("navToggle");
const siteNav = document.getElementById("siteNav");

if (navToggle && siteNav) {
    navToggle.addEventListener("click", () => {
        const isOpen = siteNav.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });
}

// Configure WhatsApp, Call, Google Reviews & Social links safely
function configureContactLinks() {
    const validPhone = /^\d{10,15}$/.test(BUSINESS_PHONE);

    document.querySelectorAll("[data-whatsapp-link]").forEach(el => {
        if (validPhone) {
            el.href = `https://wa.me/${BUSINESS_PHONE}?text=${encodeURIComponent(
                "Hello Indore Waterproofing, I would like to book a waterproofing site inspection."
            )}`;
            el.target = "_blank";
            el.rel = "noopener noreferrer";
        } else {
            el.removeAttribute("href");
            el.title = "Business phone number will be updated soon";
        }
    });

    document.querySelectorAll("[data-call-link]").forEach(el => {
        if (validPhone) {
            el.href = `tel:+${BUSINESS_PHONE}`;
        } else {
            el.removeAttribute("href");
            el.title = "Business phone number will be updated soon";
        }
    });

    document.querySelectorAll("[data-google-reviews]").forEach(el => {
        if (GOOGLE_REVIEWS_URL) {
            el.href = GOOGLE_REVIEWS_URL;
            el.target = "_blank";
            el.rel = "noopener noreferrer";
        } else {
            el.removeAttribute("href");
            el.title = "Google Reviews link will be added once verified";
        }
    });

    Object.entries(SOCIAL_URLS).forEach(([key, url]) => {
        document.querySelectorAll(`[data-social="${key}"]`).forEach(el => {
            if (url) {
                el.href = url;
                el.target = "_blank";
                el.rel = "noopener noreferrer";
            } else {
                el.removeAttribute("href");
                el.title = "Social profile link to be added";
            }
        });
    });
}

configureContactLinks();

// Always-visible Floating Call + WhatsApp bar on all public pages
function mountFloatingContactBar() {
    if (window.location.pathname.startsWith("/admin")) return;

    // Remove any static floating bar so we render one consistent bar everywhere
    document.querySelectorAll(".floating-cta").forEach(el => el.remove());

    const bar = document.createElement("div");
    bar.className = "floating-cta";
    bar.setAttribute("aria-label", "Quick call and WhatsApp actions");

    const callBtn = document.createElement("a");
    callBtn.className = "floating-btn floating-call";
    callBtn.setAttribute("data-call-link", "");
    callBtn.textContent = "📞 Call Now";

    const waBtn = document.createElement("a");
    waBtn.className = "floating-btn floating-whatsapp";
    waBtn.setAttribute("data-whatsapp-link", "");
    waBtn.textContent = "💬 WhatsApp";

    bar.appendChild(callBtn);
    bar.appendChild(waBtn);
    document.body.appendChild(bar);

    configureContactLinks();
}

mountFloatingContactBar();

// Package buttons pre-fill the enquiry form message
document.querySelectorAll("[data-select-package]").forEach(btn => {
    btn.addEventListener("click", () => {
        const pkgName = btn.getAttribute("data-select-package");
        const msg = document.getElementById("customerMessage");
        if (msg && pkgName) {
            msg.value = `Interested in the ${pkgName} waterproofing package. Please schedule a site inspection.`;
        }
    });
});

// Shared Enquiry Form Handler (supports multiple forms via data-enquiry-form or #enquiryForm)
const enquiryForms = document.querySelectorAll("form[data-enquiry-form], #enquiryForm");

enquiryForms.forEach(form => {
    const statusMessage =
        form.querySelector("[data-form-status]") ||
        document.getElementById("formStatus");

    const params = new URLSearchParams(window.location.search);
    const requestedService = params.get("service");
    if (requestedService && form.elements.service) {
        const match = Array.from(form.elements.service.options).find(
            opt => opt.value.toLowerCase() === requestedService.toLowerCase()
        );
        if (match) {
            form.elements.service.value = match.value;
        }
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        if (statusMessage) {
            statusMessage.className = "form-status";
            statusMessage.textContent = "Submitting your enquiry...";
        }

        const data = Object.fromEntries(new FormData(form).entries());
        data.consent = Boolean(form.elements.consent && form.elements.consent.checked);
        data.turnstileToken = data["cf-turnstile-response"] || "";
        delete data["cf-turnstile-response"];

        try {
            const response = await fetch("/api/enquiries", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.error || "Submission failed");
            }

            if (statusMessage) {
                statusMessage.className = "form-status is-success";
                statusMessage.textContent =
                    "Thank you! Your enquiry has been saved. Our team will contact you soon.";
            }
            form.reset();

            if (window.turnstile) {
                window.turnstile.reset();
            }
        } catch (error) {
            if (statusMessage) {
                statusMessage.className = "form-status is-error";
                statusMessage.textContent =
                    error.message || "Unable to submit your enquiry. Please try again.";
            }
        } finally {
            submitButton.disabled = false;
        }
    });
});
