const rows = document.getElementById("enquiryRows");
const total = document.getElementById("total");
const adminStatus = document.getElementById("adminStatus");
const statusFilter = document.getElementById("statusFilter");
const searchInput = document.getElementById("searchInput");
const refreshBtn = document.getElementById("refreshBtn");
const exportBtn = document.getElementById("exportBtn");

const STATUSES = [
    "New",
    "Contacted",
    "Site Visit",
    "Quotation Sent",
    "Follow-up",
    "Confirmed",
    "Completed",
    "Lost"
];

let allEnquiries = [];

function setStatus(message, isError = false) {
    adminStatus.textContent = message;
    adminStatus.className = isError
        ? "form-status is-error"
        : "form-status is-success";
}

function getFilteredEnquiries() {
    const selectedStatus = statusFilter ? statusFilter.value : "ALL";
    const query = searchInput ? searchInput.value.trim().toLowerCase() : "";

    return allEnquiries.filter(item => {
        if (selectedStatus !== "ALL" && item.status !== selectedStatus) {
            return false;
        }
        if (!query) return true;
        const haystack = [
            item.name,
            item.phone,
            item.service,
            item.location,
            item.message
        ]
            .join(" ")
            .toLowerCase();
        return haystack.includes(query);
    });
}

function renderRows() {
    const list = getFilteredEnquiries();
    total.textContent = String(list.length);
    rows.replaceChildren();

    if (list.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 8;
        td.textContent = "No enquiries found.";
        tr.appendChild(td);
        rows.appendChild(tr);
        return;
    }

    list.forEach(enquiry => {
        const tr = document.createElement("tr");

        const plainValues = [
            enquiry.id,
            enquiry.name,
            enquiry.phone,
            enquiry.service,
            enquiry.location,
            enquiry.message || "—"
        ];

        plainValues.forEach(val => {
            const td = document.createElement("td");
            td.textContent = val ?? "";
            tr.appendChild(td);
        });

        // Quotation amount cell
        const quoteCell = document.createElement("td");
        const quoteInput = document.createElement("input");
        quoteInput.type = "number";
        quoteInput.min = "0";
        quoteInput.step = "100";
        quoteInput.placeholder = "INR";
        quoteInput.value =
            enquiry.quotation_amount !== null && enquiry.quotation_amount !== undefined
                ? String(enquiry.quotation_amount)
                : "";
        quoteInput.setAttribute("aria-label", `Quotation amount for enquiry ${enquiry.id}`);

        quoteInput.addEventListener("change", async () => {
            await updateEnquiry(enquiry.id, {
                quotation_amount: quoteInput.value === "" ? null : Number(quoteInput.value)
            });
        });

        quoteCell.appendChild(quoteInput);
        tr.appendChild(quoteCell);

        // Status select cell
        const statusCell = document.createElement("td");
        const select = document.createElement("select");
        select.setAttribute("aria-label", `Status for enquiry ${enquiry.id}`);

        STATUSES.forEach(st => {
            const option = document.createElement("option");
            option.value = st;
            option.textContent = st;
            select.appendChild(option);
        });

        select.value = enquiry.status || "New";
        select.addEventListener("change", async () => {
            await updateEnquiry(enquiry.id, { status: select.value });
        });

        statusCell.appendChild(select);
        tr.appendChild(statusCell);

        rows.appendChild(tr);
    });
}

async function updateEnquiry(id, payload) {
    try {
        const response = await fetch(`/api/admin/enquiries/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || "Unable to update enquiry.");
        }

        const target = allEnquiries.find(e => e.id === id);
        if (target) {
            Object.assign(target, payload);
        }
        setStatus(`Enquiry #${id} updated.`);
    } catch (error) {
        setStatus(error.message || "Unable to update enquiry.", true);
        await loadEnquiries();
    }
}

async function loadEnquiries() {
    try {
        adminStatus.textContent = "Loading enquiries...";
        adminStatus.className = "form-status";

        const response = await fetch("/api/admin/enquiries", { cache: "no-store" });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || "Access denied or API unavailable");
        }

        allEnquiries = await response.json();
        renderRows();
        setStatus(`Loaded ${allEnquiries.length} enquiry record(s).`);
    } catch (error) {
        allEnquiries = [];
        renderRows();
        setStatus(
            `${error.message}. Make sure Cloudflare Access is configured (or ALLOW_LOCAL_DEV_ADMIN=true locally).`,
            true
        );
    }
}

function exportCsv() {
    const list = getFilteredEnquiries();
    if (list.length === 0) {
        setStatus("Nothing to export.", true);
        return;
    }

    const headers = [
        "id",
        "name",
        "phone",
        "service",
        "location",
        "message",
        "status",
        "quotation_amount",
        "created_at"
    ];
    const escapeCell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csvLines = [
        headers.join(","),
        ...list.map(row => headers.map(h => escapeCell(row[h])).join(","))
    ];

    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "indore-waterproofing-enquiries.csv";
    link.click();
    URL.revokeObjectURL(url);
}

if (statusFilter) statusFilter.addEventListener("change", renderRows);
if (searchInput) searchInput.addEventListener("input", renderRows);
if (refreshBtn) refreshBtn.addEventListener("click", loadEnquiries);
if (exportBtn) exportBtn.addEventListener("click", exportCsv);

loadEnquiries();
