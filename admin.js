(() => {
    const ADMIN_TOKEN_KEY = "diamond_shop_admin_token_v2";
    const API_BASE = "/api";
    const ADMIN_ORDER_REFRESH_MS = 8000;
    const STATUS_OPTIONS = [
        "Pending",
        "Processing",
        "Filled",
        "Need Receipt",
        "Rejected"
    ];
    const REPLY_PRESETS = [
        { label: "Processing", reply: "Your order is being processed." },
        { label: "Filled", reply: "Your order has been filled." },
        { label: "Need receipt", reply: "Please upload a clearer receipt or payment proof." },
        { label: "Delay", reply: "We received your order and will update you shortly." },
        { label: "Rejected", reply: "Your order has been rejected." }
    ];

    const defaultConfig = {
        brandName: "Diamond Shop",
        brandSubtitle: "Simple MLBB top up",
        heroTag: "Website order flow",
        heroTitle: "Clear MLBB top up with easy order tracking.",
        heroDescription: "Customers can place orders and track them by order ID in a clean customer-only view. Admin updates stay on the private admin page.",
        noticeText: "Prices may change at any time.",
        noticeSubtext: "Orders sync through the live website server, and admin updates are handled on the private admin page only.",
        paymentPhone: "09452459546",
        paymentName: "SithuMaung",
        featured: {
            label: "Popular",
            name: "Weekly Pass",
            description: "Best quick-pick option for regular top up orders.",
            price: "6,650 ks"
        },
        packages: {
            quick: [
                { label: "11 Diamonds", name: "11 Diamonds", price: "1,100 ks" },
                { label: "22 Diamonds", name: "22 Diamonds", price: "2,200 ks" },
                { label: "56 Diamonds", name: "56 Diamonds", price: "4,800 ks" },
                { label: "112 Diamonds", name: "112 Diamonds", price: "8,900 ks" }
            ],
            main: [
                { label: "86 Diamonds", name: "86 Diamonds", price: "6,400 ks" },
                { label: "172 Diamonds", name: "172 Diamonds", price: "11,500 ks" },
                { label: "257 Diamonds", name: "257 Diamonds", price: "16,700 ks", note: "Recharge incomplete" },
                { label: "343 Diamonds", name: "343 Diamonds", price: "21,700 ks" },
                { label: "429 Diamonds", name: "429 Diamonds", price: "26,700 ks" },
                { label: "514 Diamonds", name: "514 Diamonds", price: "31,700 ks", note: "Recharge incomplete" },
                { label: "600 Diamonds", name: "600 Diamonds", price: "36,900 ks" },
                { label: "706 Diamonds", name: "706 Diamonds", price: "42,300 ks" },
                { label: "963 Diamonds", name: "963 Diamonds", price: "58,000 ks" },
                { label: "1049 Diamonds", name: "1049 Diamonds", price: "63,000 ks", note: "Recharge incomplete" },
                { label: "1135 Diamonds", name: "1135 Diamonds", price: "68,000 ks" },
                { label: "1412 Diamonds", name: "1412 Diamonds", price: "84,500 ks" },
                { label: "2195 Diamonds", name: "2195 Diamonds", price: "126,900 ks" },
                { label: "3688 Diamonds", name: "3688 Diamonds", price: "209,500 ks" },
                { label: "5532 Diamonds", name: "5532 Diamonds", price: "324,000 ks" },
                { label: "9288 Diamonds", name: "9288 Diamonds", price: "547,000 ks" }
            ],
            bonus: [
                { label: "50 + 50", name: "50 + 50 Double Diamonds", price: "4,250 ks" },
                { label: "150 + 150", name: "150 + 150 Double Diamonds", price: "11,900 ks" },
                { label: "250 + 250", name: "250 + 250 Double Diamonds", price: "17,900 ks" },
                { label: "500 + 500", name: "500 + 500 Double Diamonds", price: "34,900 ks" }
            ],
            bonusFootnote: "Double diamond bonus is only available for the first recharge."
        },
        paymentMethods: [
            { name: "Kpay", image: "Image/k.png", description: "Transfer with KBZPay." },
            { name: "Wave Pay", image: "Image/wave.png", description: "Transfer with Wave Pay." },
            { name: "Aya Pay", image: "Image/aya.png", description: "Transfer with AYA Pay." }
        ]
    };

    let siteConfig = deepClone(defaultConfig);
    let adminOrders = [];
    let adminOrderRefreshTimer = 0;
    let adminRefreshInFlight = false;
    let pendingOrderRender = false;

    const getById = (id) => document.getElementById(id);

    function deepClone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function isText(value) {
        return typeof value === "string" && value.trim() !== "";
    }

    function normalizeStatus(status) {
        if (status === "Completed" || status === "Confirmed") {
            return "Filled";
        }

        if (status === "Cancelled") {
            return "Rejected";
        }

        return STATUS_OPTIONS.includes(status) ? status : "Pending";
    }

    function normalizeNamedItems(rawItems, fallbackItems) {
        if (!Array.isArray(rawItems)) {
            return deepClone(fallbackItems);
        }

        const cleaned = rawItems
            .filter((item) => item && typeof item === "object")
            .map((item) => {
                const name = isText(item.name) ? item.name.trim() : "";
                const label = isText(item.label) ? item.label.trim() : name;
                const price = isText(item.price) ? item.price.trim() : "";

                if (!name || !label || !price) {
                    return null;
                }

                const nextItem = {
                    label,
                    name,
                    price
                };

                if (isText(item.note)) {
                    nextItem.note = item.note.trim();
                }

                return nextItem;
            })
            .filter(Boolean);

        return cleaned.length ? cleaned : deepClone(fallbackItems);
    }

    function normalizePaymentMethods(rawItems, fallbackItems) {
        if (!Array.isArray(rawItems)) {
            return deepClone(fallbackItems);
        }

        const cleaned = rawItems
            .filter((item) => item && typeof item === "object")
            .map((item) => {
                const name = isText(item.name) ? item.name.trim() : "";
                const image = isText(item.image) ? item.image.trim() : "";
                const description = isText(item.description) ? item.description.trim() : "";

                if (!name || !image || !description) {
                    return null;
                }

                return {
                    name,
                    image,
                    description
                };
            })
            .filter(Boolean);

        return cleaned.length ? cleaned : deepClone(fallbackItems);
    }

    function normalizeConfig(rawConfig) {
        const config = deepClone(defaultConfig);
        const source = rawConfig && typeof rawConfig === "object" ? rawConfig : {};

        [
            "brandName",
            "brandSubtitle",
            "heroTag",
            "heroTitle",
            "heroDescription",
            "noticeText",
            "noticeSubtext",
            "paymentPhone",
            "paymentName"
        ].forEach((field) => {
            config[field] = isText(source[field]) ? source[field].trim() : config[field];
        });

        if (source.featured && typeof source.featured === "object") {
            ["label", "name", "description", "price"].forEach((field) => {
                config.featured[field] = isText(source.featured[field])
                    ? source.featured[field].trim()
                    : config.featured[field];
            });
        }

        if (source.packages && typeof source.packages === "object") {
            config.packages.quick = normalizeNamedItems(source.packages.quick, config.packages.quick);
            config.packages.main = normalizeNamedItems(source.packages.main, config.packages.main);
            config.packages.bonus = normalizeNamedItems(source.packages.bonus, config.packages.bonus);
            config.packages.bonusFootnote = isText(source.packages.bonusFootnote)
                ? source.packages.bonusFootnote.trim()
                : config.packages.bonusFootnote;
        }

        config.paymentMethods = normalizePaymentMethods(source.paymentMethods, config.paymentMethods);
        return config;
    }

    function normalizeOrder(rawOrder) {
        if (!rawOrder || typeof rawOrder !== "object") {
            return null;
        }

        return {
            id: String(rawOrder.id || "").trim().toUpperCase(),
            status: normalizeStatus(rawOrder.status),
            adminReply: isText(rawOrder.adminReply) ? rawOrder.adminReply.trim() : "Waiting for admin review.",
            createdAt: String(rawOrder.createdAt || ""),
            updatedAt: String(rawOrder.updatedAt || ""),
            packageName: String(rawOrder.packageName || ""),
            packagePrice: String(rawOrder.packagePrice || ""),
            paymentMethod: String(rawOrder.paymentMethod || ""),
            playerId: String(rawOrder.playerId || ""),
            serverId: String(rawOrder.serverId || ""),
            nickname: String(rawOrder.nickname || ""),
            receiptFileName: String(rawOrder.receiptFileName || ""),
            receiptNote: String(rawOrder.receiptNote || "")
        };
    }

    function getAdminToken() {
        return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
    }

    function setAdminToken(token) {
        if (token) {
            sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
        } else {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        }
    }

    function isAdminUnlocked() {
        return Boolean(getAdminToken());
    }

    function setText(id, value) {
        const element = getById(id);

        if (element) {
            element.textContent = value;
        }
    }

    function setMessage(id, message, type) {
        const element = getById(id);

        if (!element) {
            return;
        }

        element.textContent = message;
        element.className = type ? `admin-message ${type}` : "admin-message";
    }

    function escapeHtml(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatDate(value) {
        if (!value) {
            return "-";
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleString();
    }

    function getReplyPreviewText(value) {
        return String(value || "").trim() || "Waiting for admin review.";
    }

    function getStatusActionClass(status) {
        if (status === "Filled") {
            return "button-confirm";
        }

        if (status === "Need Receipt") {
            return "button-warning";
        }

        if (status === "Rejected") {
            return "button-reject";
        }

        return "button-secondary";
    }

    function getStatusActionLabel(status) {
        if (status === "Rejected") {
            return "Reject";
        }

        return status;
    }

    function buildReplyPresetButtons(currentReply) {
        const activeReply = String(currentReply || "").trim();

        return REPLY_PRESETS.map((preset) => {
            const isActive = activeReply === preset.reply ? " is-active" : "";

            return `
                <button class="quick-reply-button${isActive}" type="button" data-template="${escapeHtml(preset.reply)}">
                    ${escapeHtml(preset.label)}
                </button>
            `;
        }).join("");
    }

    function buildStatusActionButtons(order) {
        const currentStatus = normalizeStatus(order.status);

        return ["Processing", "Filled", "Need Receipt", "Rejected"].map((status) => {
            const isCurrent = currentStatus === status ? " is-current" : "";

            return `
                <button
                    class="button button-small ${getStatusActionClass(status)} status-action-button${isCurrent}"
                    type="button"
                    data-order-id="${escapeHtml(order.id)}"
                    data-status="${escapeHtml(status)}"
                >
                    ${escapeHtml(getStatusActionLabel(status))}
                </button>
            `;
        }).join("");
    }

    async function apiRequest(path, options = {}) {
        const headers = new Headers(options.headers || {});
        const token = getAdminToken();
        let body = options.body;

        if (token) {
            headers.set("X-Admin-Token", token);
        }

        if (body !== undefined && body !== null && typeof body !== "string") {
            headers.set("Content-Type", "application/json");
            body = JSON.stringify(body);
        }

        let response;

        try {
            response = await fetch(`${API_BASE}${path}`, {
                method: options.method || "GET",
                headers,
                body
            });
        } catch (error) {
            throw new Error("Could not reach the live website server.");
        }

        if (options.expectBlob) {
            if (!response.ok) {
                let message = "Request failed.";

                try {
                    const payload = await response.json();
                    message = payload && payload.error ? payload.error : message;
                } catch (error) {
                    message = response.statusText || message;
                }

                if (response.status === 401) {
                    setAdminToken("");
                    updateAdminVisibility();
                }

                throw new Error(message);
            }

            return response.blob();
        }

        const contentType = response.headers.get("content-type") || "";
        let payload = null;

        if (contentType.includes("application/json")) {
            payload = await response.json();
        } else if (response.status !== 204) {
            payload = await response.text();
        }

        if (!response.ok) {
            if (response.status === 401) {
                setAdminToken("");
                updateAdminVisibility();
            }

            throw new Error(
                payload && typeof payload === "object" && payload.error
                    ? payload.error
                    : "Request failed."
            );
        }

        return payload;
    }

    async function loadRemoteConfig() {
        const response = await apiRequest("/store");
        siteConfig = normalizeConfig(response && response.config);
        return siteConfig;
    }

    async function verifyAdminSession() {
        if (!isAdminUnlocked()) {
            return false;
        }

        try {
            await apiRequest("/admin/session");
            return true;
        } catch (error) {
            setAdminToken("");
            return false;
        }
    }

    async function loginAdmin(passcode) {
        const response = await apiRequest("/admin/login", {
            method: "POST",
            body: { passcode }
        });

        return response && response.token ? String(response.token) : "";
    }

    async function logoutAdmin() {
        if (!isAdminUnlocked()) {
            return;
        }

        try {
            await apiRequest("/admin/logout", { method: "POST" });
        } catch (error) {
            return;
        }
    }

    async function fetchAdminOrders() {
        const response = await apiRequest("/admin/orders");
        adminOrders = Array.isArray(response && response.orders)
            ? response.orders.map(normalizeOrder).filter(Boolean)
            : [];

        return adminOrders;
    }

    async function saveRemoteSettings(nextConfig) {
        const response = await apiRequest("/admin/store", {
            method: "PUT",
            body: { config: nextConfig }
        });

        siteConfig = normalizeConfig(response && response.config);
        return siteConfig;
    }

    async function resetRemoteSettings() {
        const response = await apiRequest("/admin/store/reset", {
            method: "POST"
        });

        siteConfig = normalizeConfig(response && response.config);
        return siteConfig;
    }

    async function updateRemoteOrder(orderId, updates) {
        const response = await apiRequest(`/admin/orders/${encodeURIComponent(orderId)}`, {
            method: "PATCH",
            body: updates
        });

        return normalizeOrder(response && response.order);
    }

    async function fetchReceiptBlob(orderId) {
        return apiRequest(`/admin/orders/${encodeURIComponent(orderId)}/receipt`, {
            expectBlob: true
        });
    }

    function updateAdminVisibility() {
        const gate = getById("admin-gate");
        const shell = getById("admin-shell");

        if (isAdminUnlocked()) {
            gate.classList.add("is-hidden");
            shell.classList.remove("is-hidden");
            startAdminOrderRefresh();
        } else {
            gate.classList.remove("is-hidden");
            shell.classList.add("is-hidden");
            stopAdminOrderRefresh();
        }
    }

    function isReplyEditorActive() {
        return Boolean(document.activeElement && document.activeElement.classList.contains("admin-reply-input"));
    }

    function stopAdminOrderRefresh() {
        if (adminOrderRefreshTimer) {
            window.clearInterval(adminOrderRefreshTimer);
            adminOrderRefreshTimer = 0;
        }
    }

    function startAdminOrderRefresh() {
        stopAdminOrderRefresh();

        if (!isAdminUnlocked()) {
            return;
        }

        adminOrderRefreshTimer = window.setInterval(() => {
            refreshAdminData(true);
        }, ADMIN_ORDER_REFRESH_MS);
    }

    function populateSettingsForm() {
        getById("admin-brand-name").value = siteConfig.brandName;
        getById("admin-brand-subtitle").value = siteConfig.brandSubtitle;
        getById("admin-hero-tag").value = siteConfig.heroTag;
        getById("admin-hero-title").value = siteConfig.heroTitle;
        getById("admin-hero-description").value = siteConfig.heroDescription;
        getById("admin-payment-phone").value = siteConfig.paymentPhone;
        getById("admin-payment-name").value = siteConfig.paymentName;
        getById("admin-notice-text").value = siteConfig.noticeText;
        getById("admin-notice-subtext").value = siteConfig.noticeSubtext;
    }

    function renderAdminOverview() {
        const counts = {
            total: adminOrders.length,
            pending: 0,
            processing: 0,
            filled: 0,
            rejected: 0
        };

        adminOrders.forEach((order) => {
            const status = normalizeStatus(order.status);

            if (status === "Pending") {
                counts.pending += 1;
            } else if (status === "Processing") {
                counts.processing += 1;
            } else if (status === "Filled") {
                counts.filled += 1;
            } else if (status === "Rejected") {
                counts.rejected += 1;
            }
        });

        setText("stat-total", String(counts.total));
        setText("stat-pending", String(counts.pending));
        setText("stat-processing", String(counts.processing));
        setText("stat-filled", String(counts.filled));
        setText("stat-rejected", String(counts.rejected));
    }

    function getFilteredOrders() {
        const query = getById("admin-order-search").value.trim().toLowerCase();

        if (!query) {
            return adminOrders;
        }

        return adminOrders.filter((order) => {
            return [
                order.id,
                order.playerId,
                order.serverId,
                order.nickname,
                order.packageName,
                order.paymentMethod
            ].some((value) => String(value || "").toLowerCase().includes(query));
        });
    }

    function createAdminOrderCard(order) {
        return `
            <article class="admin-order-card" data-order-id="${escapeHtml(order.id)}">
                <div class="admin-order-head">
                    <div>
                        <strong>${escapeHtml(order.id)}</strong>
                        <p class="track-meta">Created: ${escapeHtml(formatDate(order.createdAt))}</p>
                    </div>
                    <span class="status-badge ${escapeHtml(`status-${String(order.status || "").toLowerCase().replace(/\s+/g, "-")}`)}">${escapeHtml(order.status)}</span>
                </div>

                <div class="order-detail-grid">
                    <div class="order-detail">
                        <span>Player</span>
                        <strong>${escapeHtml(order.nickname)} (${escapeHtml(order.playerId)}/${escapeHtml(order.serverId)})</strong>
                    </div>
                    <div class="order-detail">
                        <span>Package</span>
                        <strong>${escapeHtml(order.packageName)} - ${escapeHtml(order.packagePrice)}</strong>
                    </div>
                    <div class="order-detail">
                        <span>Payment</span>
                        <strong>${escapeHtml(order.paymentMethod)}</strong>
                    </div>
                    <div class="order-detail">
                        <span>Receipt</span>
                        <strong>${escapeHtml(order.receiptFileName)}</strong>
                    </div>
                </div>

                <div class="admin-thread">
                    <section class="thread-bubble thread-bubble-customer">
                        <div class="thread-bubble-head">
                            <span class="thread-chip">Customer note</span>
                            <span class="thread-chip-subtle">From receipt upload</span>
                        </div>
                        <p>${escapeHtml(order.receiptNote || "No note from customer.")}</p>
                    </section>

                    <section class="reply-composer">
                        <div class="reply-composer-head">
                            <div>
                                <span class="thread-chip thread-chip-admin">Admin reply</span>
                                <h4>Customer-facing update</h4>
                            </div>
                            <span class="reply-visibility">Visible on tracking page</span>
                        </div>

                        <div class="reply-preset-row" aria-label="Quick reply suggestions">
                            ${buildReplyPresetButtons(order.adminReply)}
                        </div>

                        <label class="admin-reply-field field">
                            <span>Reply message</span>
                            <textarea class="admin-reply-input" placeholder="Write a short reply for the customer.">${escapeHtml(order.adminReply || "")}</textarea>
                        </label>

                        <div class="reply-preview">
                            <span class="reply-label">Customer will see</span>
                            <p class="reply-preview-text">${escapeHtml(getReplyPreviewText(order.adminReply))}</p>
                        </div>
                    </section>
                </div>

                <div class="admin-order-actions">
                    <div class="admin-action-cluster">
                        <span class="reply-label">Set status</span>
                        <div class="action-button-row">
                            ${buildStatusActionButtons(order)}
                        </div>
                    </div>

                    <div class="admin-action-cluster admin-action-cluster-tools">
                        <span class="reply-label">Reply tools</span>
                        <div class="action-button-row">
                            <button class="button button-small button-primary save-reply-button" type="button" data-order-id="${escapeHtml(order.id)}">Save Reply</button>
                            <button class="button button-small button-secondary view-receipt-button" type="button" data-order-id="${escapeHtml(order.id)}">View Receipt</button>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }

    function renderAdminOrders() {
        const container = getById("admin-orders");
        const orders = getFilteredOrders();

        if (!orders.length) {
            container.innerHTML = '<p class="empty-copy">No matching orders.</p>';
            return;
        }

        container.innerHTML = orders.map(createAdminOrderCard).join("");
    }

    function syncQuickReplyState(card, replyValue) {
        card.querySelectorAll(".quick-reply-button").forEach((button) => {
            button.classList.toggle("is-active", (button.dataset.template || "").trim() === replyValue);
        });
    }

    function updateReplyPreview(card) {
        if (!card) {
            return;
        }

        const replyInput = card.querySelector(".admin-reply-input");
        const replyPreview = card.querySelector(".reply-preview-text");

        if (!replyInput || !replyPreview) {
            return;
        }

        const replyValue = getReplyPreviewText(replyInput.value);
        replyPreview.textContent = replyValue;
        syncQuickReplyState(card, replyInput.value.trim());
    }

    function flushPendingOrderRender() {
        if (!pendingOrderRender || isReplyEditorActive()) {
            return;
        }

        pendingOrderRender = false;
        renderAdminOrders();
    }

    function defaultReplyForStatus(status) {
        if (status === "Processing") {
            return "Your order is being processed.";
        }

        if (status === "Filled") {
            return "Your order has been filled.";
        }

        if (status === "Need Receipt") {
            return "Please upload a clearer receipt or payment proof.";
        }

        if (status === "Rejected") {
            return "Your order has been rejected.";
        }

        return "Order updated.";
    }

    function shouldAutofillStatusReply(reply) {
        const value = String(reply || "").trim();

        if (!value || value === "Waiting for admin review." || value === "Order updated.") {
            return true;
        }

        return REPLY_PRESETS.some((preset) => preset.reply === value);
    }

    async function refreshAdminData(silent) {
        if (!isAdminUnlocked()) {
            adminOrders = [];
            pendingOrderRender = false;
            renderAdminOverview();
            renderAdminOrders();
            return;
        }

        if (adminRefreshInFlight) {
            return;
        }

        adminRefreshInFlight = true;

        try {
            await fetchAdminOrders();
            renderAdminOverview();

            if (isReplyEditorActive()) {
                pendingOrderRender = true;
            } else {
                pendingOrderRender = false;
                renderAdminOrders();
            }
        } catch (error) {
            if (!silent) {
                setMessage("admin-orders-message", error.message || "Could not load orders.", "error");
            }
        } finally {
            adminRefreshInFlight = false;
        }
    }

    async function unlockAdminPanel() {
        const input = getById("admin-passcode");
        const passcode = input.value.trim();

        if (!passcode) {
            setMessage("admin-auth-message", "Enter the admin passcode first.", "error");
            return;
        }

        try {
            const token = await loginAdmin(passcode);

            if (!token) {
                throw new Error("Admin login failed.");
            }

            input.value = "";
            setAdminToken(token);
            setMessage("admin-auth-message", "", "");
            updateAdminVisibility();
            await refreshAdminData(true);
        } catch (error) {
            setMessage("admin-auth-message", error.message || "Wrong admin passcode.", "error");
        }
    }

    async function lockAdminPanel() {
        await logoutAdmin();
        setAdminToken("");
        adminOrders = [];
        pendingOrderRender = false;
        getById("admin-passcode").value = "";
        setMessage("admin-auth-message", "", "");
        setMessage("admin-settings-message", "", "");
        setMessage("admin-orders-message", "", "");
        updateAdminVisibility();
        renderAdminOverview();
        renderAdminOrders();
    }

    async function saveSettings(event) {
        event.preventDefault();

        const nextConfig = {
            ...siteConfig,
            brandName: getById("admin-brand-name").value.trim(),
            brandSubtitle: getById("admin-brand-subtitle").value.trim(),
            heroTag: getById("admin-hero-tag").value.trim(),
            heroTitle: getById("admin-hero-title").value.trim(),
            heroDescription: getById("admin-hero-description").value.trim(),
            paymentPhone: getById("admin-payment-phone").value.trim(),
            paymentName: getById("admin-payment-name").value.trim(),
            noticeText: getById("admin-notice-text").value.trim(),
            noticeSubtext: getById("admin-notice-subtext").value.trim()
        };

        try {
            await saveRemoteSettings(nextConfig);
            renderAdminPage();
            setMessage("admin-settings-message", "Store settings saved.", "success");
        } catch (error) {
            setMessage("admin-settings-message", error.message || "Could not save settings.", "error");
        }
    }

    async function resetSettings() {
        try {
            await resetRemoteSettings();
            renderAdminPage();
            setMessage("admin-settings-message", "Store settings reset to default.", "success");
        } catch (error) {
            setMessage("admin-settings-message", error.message || "Could not reset settings.", "error");
        }
    }

    async function applyStatusUpdate(orderId, card, status) {
        const replyInput = card.querySelector(".admin-reply-input");
        const typedReply = replyInput.value.trim();
        const suggestedReply = defaultReplyForStatus(status);
        const reply = shouldAutofillStatusReply(typedReply) ? suggestedReply : typedReply;

        if (replyInput && reply !== typedReply) {
            replyInput.value = reply;
            updateReplyPreview(card);
        }

        try {
            const updatedOrder = await updateRemoteOrder(orderId, {
                status,
                adminReply: reply
            });

            if (!updatedOrder) {
                throw new Error(`Could not update ${orderId}.`);
            }

            await refreshAdminData(true);
            setMessage("admin-orders-message", `Updated ${orderId} to ${status}.`, "success");
        } catch (error) {
            setMessage("admin-orders-message", error.message || `Could not update ${orderId}.`, "error");
        }
    }

    async function saveReplyOnly(orderId, card) {
        const replyInput = card.querySelector(".admin-reply-input");
        const reply = replyInput.value.trim() || "Waiting for admin review.";

        try {
            const updatedOrder = await updateRemoteOrder(orderId, {
                adminReply: reply
            });

            if (!updatedOrder) {
                throw new Error(`Could not update ${orderId}.`);
            }

            await refreshAdminData(true);
            setMessage("admin-orders-message", `Saved reply for ${orderId}.`, "success");
        } catch (error) {
            setMessage("admin-orders-message", error.message || `Could not update ${orderId}.`, "error");
        }
    }

    async function openStoredReceipt(orderId) {
        if (!isAdminUnlocked()) {
            window.alert("Unlock admin before viewing receipts.");
            return;
        }

        try {
            const blob = await fetchReceiptBlob(orderId);
            const objectUrl = URL.createObjectURL(blob);
            window.open(objectUrl, "_blank", "noopener");
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        } catch (error) {
            window.alert(error.message || "Could not open the stored receipt.");
        }
    }

    function renderAdminPage() {
        setText("admin-brand-name-display", siteConfig.brandName);
        setText("admin-brand-subtitle-display", siteConfig.brandSubtitle);
        populateSettingsForm();
        renderAdminOverview();
        renderAdminOrders();
        updateAdminVisibility();
    }

    async function bootstrap() {
        renderAdminPage();

        if (window.location.protocol === "file:") {
            setMessage("admin-auth-message", "Open this page through server.py to use the live admin controls.", "error");
            return;
        }

        try {
            await loadRemoteConfig();
        } catch (error) {
            setMessage("admin-auth-message", "Server unavailable. Start server.py first.", "error");
        }

        renderAdminPage();

        if (await verifyAdminSession()) {
            await refreshAdminData(true);
        } else {
            updateAdminVisibility();
        }
    }

    document.addEventListener("click", (event) => {
        const quickReplyButton = event.target.closest(".quick-reply-button");
        const viewReceiptButton = event.target.closest(".view-receipt-button");
        const statusActionButton = event.target.closest(".status-action-button");
        const saveReplyButton = event.target.closest(".save-reply-button");

        if (quickReplyButton) {
            const card = quickReplyButton.closest(".admin-order-card");
            const replyInput = card ? card.querySelector(".admin-reply-input") : null;

            if (replyInput) {
                replyInput.value = quickReplyButton.dataset.template || "";
                updateReplyPreview(card);
                replyInput.focus();
                replyInput.setSelectionRange(replyInput.value.length, replyInput.value.length);
            }
        }

        if (viewReceiptButton) {
            openStoredReceipt(viewReceiptButton.dataset.orderId);
        }

        if (statusActionButton) {
            const orderId = statusActionButton.dataset.orderId;
            const status = statusActionButton.dataset.status;
            const card = statusActionButton.closest(".admin-order-card");

            if (card && orderId && status) {
                applyStatusUpdate(orderId, card, status);
            }
        }

        if (saveReplyButton) {
            const orderId = saveReplyButton.dataset.orderId;
            const card = saveReplyButton.closest(".admin-order-card");

            if (card && orderId) {
                saveReplyOnly(orderId, card);
            }
        }
    });

    document.addEventListener("input", (event) => {
        if (event.target.matches(".admin-reply-input")) {
            updateReplyPreview(event.target.closest(".admin-order-card"));
        }
    });

    document.addEventListener("focusout", (event) => {
        if (event.target.matches(".admin-reply-input")) {
            window.setTimeout(flushPendingOrderRender, 0);
        }
    });

    getById("admin-unlock").addEventListener("click", unlockAdminPanel);
    getById("admin-lock-button").addEventListener("click", lockAdminPanel);
    getById("settings-form").addEventListener("submit", saveSettings);
    getById("admin-reset-settings").addEventListener("click", resetSettings);
    getById("admin-order-search").addEventListener("input", renderAdminOrders);
    window.addEventListener("focus", () => {
        if (window.location.protocol === "file:" || !isAdminUnlocked()) {
            return;
        }

        refreshAdminData(true);
    });

    bootstrap();
})();
