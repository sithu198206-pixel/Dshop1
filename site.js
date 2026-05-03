(() => {
    const LAST_ORDER_KEY = "diamond_shop_last_order_v7";
    const API_BASE_PATH = "/api";
    const API_FALLBACK_ORIGINS = [
        "http://127.0.0.1:8000",
        "http://localhost:8000"
    ];
    const CONFIG_REFRESH_MS = 15000;
    const TRACK_REFRESH_MS = 8000;

    const STATUS_OPTIONS = [
        "Pending",
        "Processing",
        "Filled",
        "Need Receipt",
        "Rejected"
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

    const orderState = {
        packageName: "",
        packagePrice: "",
        paymentMethod: "",
        nickname: "",
        checkedUserId: "",
        checkedServerId: "",
        receiptFile: null,
        receiptNote: "",
        latestOrderId: loadLastOrderId()
    };

    let siteConfig = deepClone(defaultConfig);
    let runtimeNotice = "";
    let trackedOrderId = "";
    let configRefreshTimer = 0;
    let trackedOrderRefreshTimer = 0;
    let configRefreshInFlight = false;
    let trackedOrderRefreshInFlight = false;
    let activeApiBase = "";
    let apiBaseResolvePromise = null;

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

    function loadLastOrderId() {
        try {
            return localStorage.getItem(LAST_ORDER_KEY) || "";
        } catch (error) {
            return "";
        }
    }

    function saveLastOrderId(orderId) {
        try {
            localStorage.setItem(LAST_ORDER_KEY, orderId);
        } catch (error) {
            return;
        }

        orderState.latestOrderId = orderId;
    }

    function setText(id, value) {
        const element = getById(id);

        if (element) {
            element.textContent = value;
        }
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

    function setSummaryItemState(id, isComplete) {
        const element = getById(id);

        if (element) {
            element.classList.toggle("is-complete", isComplete);
        }
    }

    function setRuntimeNotice(message) {
        runtimeNotice = message || "";
        setText("notice-subtext", runtimeNotice || siteConfig.noticeSubtext);
    }

    function buildApiBaseCandidates() {
        const candidates = [];
        const seen = new Set();

        function addBase(origin) {
            if (!origin) {
                return;
            }

            const normalizedOrigin = String(origin).replace(/\/+$/, "");
            const base = `${normalizedOrigin}${API_BASE_PATH}`;

            if (seen.has(base)) {
                return;
            }

            seen.add(base);
            candidates.push(base);
        }

        if (window.location.protocol === "http:" || window.location.protocol === "https:") {
            addBase(window.location.origin);

            if (window.location.hostname && window.location.port !== "8000") {
                addBase(`${window.location.protocol}//${window.location.hostname}:8000`);
            }
        }

        if (
            window.location.hostname &&
            window.location.hostname !== "127.0.0.1" &&
            window.location.hostname !== "localhost"
        ) {
            addBase(`http://${window.location.hostname}:8000`);
        }

        API_FALLBACK_ORIGINS.forEach(addBase);
        return candidates;
    }

    function stopTrackedOrderRefresh() {
        if (trackedOrderRefreshTimer) {
            window.clearInterval(trackedOrderRefreshTimer);
            trackedOrderRefreshTimer = 0;
        }
    }

    function startTrackedOrderRefresh() {
        stopTrackedOrderRefresh();

        if (!trackedOrderId) {
            return;
        }

        trackedOrderRefreshTimer = window.setInterval(() => {
            refreshTrackedOrder(true);
        }, TRACK_REFRESH_MS);
    }

    async function readApiPayload(response) {
        const contentType = response.headers.get("content-type") || "";

        if (contentType.includes("application/json")) {
            return response.json();
        }

        if (response.status !== 204) {
            return response.text();
        }

        return null;
    }

    async function probeApiBase(base) {
        let response;

        try {
            response = await fetch(`${base}/store`, {
                method: "GET"
            });
        } catch (error) {
            return false;
        }

        const payload = await readApiPayload(response);
        return Boolean(response.ok && payload && payload.config && typeof payload.config === "object");
    }

    async function resolveApiBase(forceRefresh = false) {
        if (activeApiBase && !forceRefresh) {
            return activeApiBase;
        }

        if (apiBaseResolvePromise && !forceRefresh) {
            return apiBaseResolvePromise;
        }

        apiBaseResolvePromise = (async () => {
            const candidates = buildApiBaseCandidates();

            for (const candidate of candidates) {
                if (await probeApiBase(candidate)) {
                    activeApiBase = candidate;
                    return candidate;
                }
            }

            activeApiBase = "";
            throw new Error("Could not reach the live website server.");
        })();

        try {
            return await apiBaseResolvePromise;
        } finally {
            apiBaseResolvePromise = null;
        }
    }

    async function requestAgainstApiBase(base, path, options = {}) {
        const headers = new Headers(options.headers || {});
        let body = options.body;

        if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== "string") {
            headers.set("Content-Type", "application/json");
            body = JSON.stringify(body);
        }

        let response;

        try {
            response = await fetch(`${base}${path}`, {
                method: options.method || "GET",
                headers,
                body
            });
        } catch (error) {
            const networkError = new Error("Could not reach the live website server.");
            networkError.isNetworkError = true;
            throw networkError;
        }

        const payload = await readApiPayload(response);

        if (!response.ok) {
            throw new Error(
                payload && typeof payload === "object" && payload.error
                    ? payload.error
                    : "Request failed."
            );
        }

        return payload;
    }

    async function apiRequest(path, options = {}) {
        const forceRefreshBase = Boolean(options.forceRefreshBase);
        const requestOptions = { ...options };

        delete requestOptions.forceRefreshBase;

        try {
            const base = await resolveApiBase(forceRefreshBase);
            return await requestAgainstApiBase(base, path, requestOptions);
        } catch (error) {
            if (error && error.isNetworkError && !forceRefreshBase) {
                activeApiBase = "";
                const fallbackBase = await resolveApiBase(true);
                return requestAgainstApiBase(fallbackBase, path, requestOptions);
            }

            throw error;
        }
    }

    async function readFileAsDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Could not read the receipt file."));
            reader.readAsDataURL(file);
        });
    }

    async function loadRemoteConfig() {
        const response = await apiRequest("/store");
        siteConfig = normalizeConfig(response && response.config);
        return siteConfig;
    }

    async function refreshSiteConfig(silent) {
        if (configRefreshInFlight) {
            return;
        }

        configRefreshInFlight = true;

        try {
            await loadRemoteConfig();
            setRuntimeNotice("");
            renderSite();
        } catch (error) {
            if (!silent) {
                setRuntimeNotice("Server unavailable. Start server.py to place and track live orders.");
            }
        } finally {
            configRefreshInFlight = false;
        }
    }

    async function fetchOrderById(orderId) {
        const response = await apiRequest(`/orders/${encodeURIComponent(orderId)}`);
        return normalizeOrder(response && response.order);
    }

    async function refreshTrackedOrder(silent) {
        if (!trackedOrderId || trackedOrderRefreshInFlight) {
            return;
        }

        trackedOrderRefreshInFlight = true;

        try {
            const order = await fetchOrderById(trackedOrderId);
            renderTrackResult(order);
        } catch (error) {
            if (!silent) {
                renderTrackResult(null);
            }
        } finally {
            trackedOrderRefreshInFlight = false;
        }
    }

    async function submitOrder(orderPayload) {
        const response = await apiRequest("/orders", {
            method: "POST",
            body: orderPayload
        });

        return normalizeOrder(response && response.order);
    }

    function createPackageCard(item) {
        const button = document.createElement("button");
        const name = document.createElement("span");
        const price = document.createElement("strong");

        button.type = "button";
        button.className = "package-card price-option";
        button.dataset.item = item.name;
        button.dataset.price = item.price;
        button.setAttribute("aria-pressed", "false");

        name.className = "package-name";
        name.textContent = item.label;
        price.textContent = item.price;

        button.appendChild(name);
        button.appendChild(price);

        if (item.note) {
            const note = document.createElement("small");
            note.textContent = item.note;
            button.appendChild(note);
        }

        return button;
    }

    function renderPackageGrid(containerId, items, emptyText) {
        const container = getById(containerId);
        container.replaceChildren();

        if (!items.length) {
            const empty = document.createElement("p");
            empty.className = "empty-note";
            empty.textContent = emptyText;
            container.appendChild(empty);
            return;
        }

        items.forEach((item) => {
            container.appendChild(createPackageCard(item));
        });
    }

    function renderFeaturedPackage() {
        const featuredButton = getById("featured-package");

        featuredButton.dataset.item = siteConfig.featured.name;
        featuredButton.dataset.price = siteConfig.featured.price;

        setText("featured-label", siteConfig.featured.label);
        setText("featured-name", siteConfig.featured.name);
        setText("featured-description", siteConfig.featured.description);
        setText("featured-price", siteConfig.featured.price);
    }

    function renderPaymentMethods() {
        const container = getById("payment-grid");
        container.replaceChildren();

        if (!siteConfig.paymentMethods.length) {
            const empty = document.createElement("p");
            empty.className = "empty-note";
            empty.textContent = "No payment methods set yet.";
            container.appendChild(empty);
            return;
        }

        siteConfig.paymentMethods.forEach((method) => {
            const button = document.createElement("button");
            const top = document.createElement("div");
            const image = document.createElement("img");
            const check = document.createElement("span");
            const copy = document.createElement("div");
            const title = document.createElement("strong");
            const description = document.createElement("p");

            button.type = "button";
            button.className = "payment-method payment-option";
            button.dataset.payment = method.name;
            button.setAttribute("aria-pressed", "false");

            top.className = "payment-method-top";
            image.src = method.image;
            image.className = "payment-logo";
            image.alt = `${method.name} logo`;

            check.className = "payment-check";
            check.textContent = "Choose";

            copy.className = "payment-copy";
            title.textContent = method.name;
            description.textContent = method.description;

            copy.appendChild(title);
            copy.appendChild(description);
            top.appendChild(image);
            top.appendChild(check);
            button.appendChild(top);
            button.appendChild(copy);

            container.appendChild(button);
        });
    }

    function getAllPackages() {
        return [
            { name: siteConfig.featured.name, price: siteConfig.featured.price },
            ...siteConfig.packages.quick,
            ...siteConfig.packages.main,
            ...siteConfig.packages.bonus
        ];
    }

    function syncSelectedVisuals() {
        document.querySelectorAll(".price-option").forEach((button) => {
            const selected = button.dataset.item === orderState.packageName && button.dataset.price === orderState.packagePrice;
            button.classList.toggle("is-selected", selected);
            button.setAttribute("aria-pressed", selected ? "true" : "false");
        });

        document.querySelectorAll(".payment-option").forEach((button) => {
            const selected = button.dataset.payment === orderState.paymentMethod;
            button.classList.toggle("is-selected", selected);
            button.setAttribute("aria-pressed", selected ? "true" : "false");

            const label = button.querySelector(".payment-check");

            if (label) {
                label.textContent = selected ? "Selected" : "Choose";
            }
        });
    }

    function normalizeNickname(value) {
        try {
            return decodeURIComponent(value);
        } catch (error) {
            return value;
        }
    }

    function hasVerifiedAccount(userId, serverId) {
        return Boolean(
            orderState.nickname &&
            orderState.checkedUserId === userId &&
            orderState.checkedServerId === serverId
        );
    }

    function clearOrderFeedback() {
        const orderStatus = getById("order-status");
        orderStatus.textContent = "";
        orderStatus.className = "order-status";
    }

    function updateReceiptUI() {
        const receiptStatus = getById("receipt-status");

        if (orderState.receiptFile) {
            receiptStatus.textContent = `Receipt ready: ${orderState.receiptFile.name}`;
            receiptStatus.className = "selection-note has-file";
            setText("summary-receipt-note", orderState.receiptFile.name);
            return;
        }

        receiptStatus.textContent = "Upload screenshot or PDF receipt before placing the order.";
        receiptStatus.className = "selection-note";
        setText("summary-receipt-note", "Upload receipt");
    }

    function updatePaymentSelectionUI() {
        const selectionNote = getById("payment-selection-note");

        if (orderState.paymentMethod) {
            selectionNote.textContent = `Selected payment: ${orderState.paymentMethod}`;
            selectionNote.classList.add("has-selection");
            return;
        }

        selectionNote.textContent = "Choose a payment channel for this order.";
        selectionNote.classList.remove("has-selection");
    }

    function updateSummary() {
        const userId = getById("Id").value.trim();
        const serverId = getById("Server").value.trim();
        const accountVerified = hasVerifiedAccount(userId, serverId);
        const orderButton = getById("order-button");

        setText(
            "selection-note",
            orderState.packageName ? `${orderState.packageName} - ${orderState.packagePrice}` : "Select a package"
        );
        setText("summary-total-note", orderState.packagePrice || "MMK total");
        setText("summary-payment-note", orderState.paymentMethod || "Choose payment");
        setText("summary-order-id", orderState.latestOrderId || "Will appear after placing order");

        if (accountVerified) {
            setText("summary-account-note", `${orderState.nickname} (${userId}/${serverId})`);
        } else if (userId && serverId) {
            setText("summary-account-note", `${userId}/${serverId} - Check account`);
        } else {
            setText("summary-account-note", "Enter ID and check account");
        }

        updatePaymentSelectionUI();
        updateReceiptUI();
        syncSelectedVisuals();

        setSummaryItemState("summary-package-row", Boolean(orderState.packageName));
        setSummaryItemState("summary-total-row", Boolean(orderState.packagePrice));
        setSummaryItemState("summary-payment-row", Boolean(orderState.paymentMethod));
        setSummaryItemState("summary-account-row", accountVerified);
        setSummaryItemState("summary-receipt-row", Boolean(orderState.receiptFile));
        setSummaryItemState("summary-order-row", Boolean(orderState.latestOrderId));

        orderButton.disabled = !Boolean(
            accountVerified &&
            orderState.packageName &&
            orderState.paymentMethod &&
            orderState.receiptFile
        );
    }

    async function fetchNickname(userId, serverId) {
        const urls = [
            `https://api.isan.eu.org/nickname/ml?id=${encodeURIComponent(userId)}&server=${encodeURIComponent(serverId)}&decode=false`,
            `https://api.isan.eu.org/nickname/ml?id=${encodeURIComponent(userId)}&zone=${encodeURIComponent(serverId)}&decode=false`
        ];

        let lastError = null;

        for (const url of urls) {
            try {
                const response = await fetch(url);

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }

                const data = await response.json();

                if (data && (data.name || data.nickname || data.success)) {
                    return data;
                }

                lastError = new Error(data && data.message ? data.message : "Name not found");
            } catch (error) {
                lastError = error;
            }
        }

        throw lastError || new Error("Request failed");
    }

    async function checkID() {
        const userId = getById("Id").value.trim();
        const serverId = getById("Server").value.trim();
        const result = getById("result");

        if (!userId || !serverId) {
            result.textContent = "Please enter both In-game ID and Server ID.";
            result.className = "result error";
            return;
        }

        result.textContent = "Checking account...";
        result.className = "result loading";

        try {
            const data = await fetchNickname(userId, serverId);
            const nickname = data.name || data.nickname;

            if (nickname) {
                orderState.nickname = normalizeNickname(nickname);
                orderState.checkedUserId = userId;
                orderState.checkedServerId = serverId;
                result.textContent = `In-game name: ${orderState.nickname}`;
                result.className = "result success";
            } else {
                orderState.nickname = "";
                orderState.checkedUserId = "";
                orderState.checkedServerId = "";
                result.textContent = data.message || "Name not found.";
                result.className = "result error";
            }
        } catch (error) {
            orderState.nickname = "";
            orderState.checkedUserId = "";
            orderState.checkedServerId = "";
            result.textContent = "Error checking ID. Please try again.";
            result.className = "result error";
        }

        updateSummary();
    }

    function handleAccountInputChange() {
        const userId = getById("Id").value.trim();
        const serverId = getById("Server").value.trim();
        const result = getById("result");

        if (
            orderState.checkedUserId &&
            (orderState.checkedUserId !== userId || orderState.checkedServerId !== serverId)
        ) {
            orderState.nickname = "";
            orderState.checkedUserId = "";
            orderState.checkedServerId = "";
            result.textContent = "ID changed. Please check the account again.";
            result.className = "result loading";
        } else if (!userId && !serverId) {
            result.textContent = "";
            result.className = "result";
        }

        clearOrderFeedback();
        updateSummary();
    }

    function resetOrderForm() {
        getById("Id").value = "";
        getById("Server").value = "";
        getById("receipt-file").value = "";
        getById("receipt-note").value = "";
        getById("result").textContent = "";
        getById("result").className = "result";

        orderState.packageName = "";
        orderState.packagePrice = "";
        orderState.paymentMethod = "";
        orderState.nickname = "";
        orderState.checkedUserId = "";
        orderState.checkedServerId = "";
        orderState.receiptFile = null;
        orderState.receiptNote = "";

        updateSummary();
    }

    async function placeOrder() {
        const orderStatus = getById("order-status");
        const userId = getById("Id").value.trim();
        const serverId = getById("Server").value.trim();
        const accountVerified = hasVerifiedAccount(userId, serverId);

        if (!accountVerified) {
            orderStatus.textContent = "Please check the account before placing the order.";
            orderStatus.className = "order-status error";
            return;
        }

        if (!orderState.packageName) {
            orderStatus.textContent = "Please select a package before placing the order.";
            orderStatus.className = "order-status error";
            return;
        }

        if (!orderState.paymentMethod) {
            orderStatus.textContent = "Please select a payment method before placing the order.";
            orderStatus.className = "order-status error";
            return;
        }

        if (!orderState.receiptFile) {
            orderStatus.textContent = "Please upload the payment receipt before placing the order.";
            orderStatus.className = "order-status error";
            return;
        }

        orderStatus.textContent = "Saving order...";
        orderStatus.className = "order-status loading";

        try {
            const receiptDataUrl = await readFileAsDataUrl(orderState.receiptFile);
            const createdOrder = await submitOrder({
                packageName: orderState.packageName,
                packagePrice: orderState.packagePrice,
                paymentMethod: orderState.paymentMethod,
                playerId: userId,
                serverId,
                nickname: orderState.nickname,
                receiptFileName: orderState.receiptFile.name,
                receiptMimeType: orderState.receiptFile.type || "",
                receiptDataUrl,
                receiptNote: orderState.receiptNote
            });

            if (!createdOrder) {
                throw new Error("Order could not be saved.");
            }

            saveLastOrderId(createdOrder.id);
            trackedOrderId = createdOrder.id;
            getById("track-order-id").value = createdOrder.id;
            renderTrackResult(createdOrder);
            startTrackedOrderRefresh();
            orderStatus.textContent = `Order placed successfully. Your order ID is ${createdOrder.id}.`;
            orderStatus.className = "order-status success";
            resetOrderForm();
        } catch (error) {
            orderStatus.textContent = error.message || "Could not save the order right now.";
            orderStatus.className = "order-status error";
        }
    }

    function getStatusClass(status) {
        return `status-${String(status || "").toLowerCase().replace(/\s+/g, "-")}`;
    }

    function renderTrackResult(order) {
        const container = getById("track-result");

        if (!order) {
            container.innerHTML = '<p class="empty-copy">Order not found. Please check the order ID.</p>';
            return;
        }

        const replyText = order.adminReply ? escapeHtml(order.adminReply) : "Waiting for admin review.";

        container.innerHTML = `
            <div class="track-result-card">
                <div class="track-head">
                    <div>
                        <strong>${escapeHtml(order.id)}</strong>
                        <p class="track-meta">Created: ${escapeHtml(formatDate(order.createdAt))}</p>
                    </div>
                    <span class="status-badge ${getStatusClass(order.status)}">${escapeHtml(order.status)}</span>
                </div>

                <div class="track-grid">
                    <div class="track-row">
                        <span>Package</span>
                        <strong>${escapeHtml(order.packageName)} - ${escapeHtml(order.packagePrice)}</strong>
                    </div>
                    <div class="track-row">
                        <span>Payment</span>
                        <strong>${escapeHtml(order.paymentMethod)}</strong>
                    </div>
                    <div class="track-row">
                        <span>Account</span>
                        <strong>${escapeHtml(order.nickname)} (${escapeHtml(order.playerId)}/${escapeHtml(order.serverId)})</strong>
                    </div>
                    <div class="track-row">
                        <span>Receipt</span>
                        <strong>${escapeHtml(order.receiptFileName)}</strong>
                    </div>
                    <div class="track-row">
                        <span>Updated</span>
                        <strong>${escapeHtml(formatDate(order.updatedAt))}</strong>
                    </div>
                </div>

                <div class="reply-box">
                    <strong>Admin reply</strong>
                    <p>${replyText}</p>
                </div>
            </div>
        `;
    }

    async function checkTrackedOrder() {
        const orderId = getById("track-order-id").value.trim().toUpperCase();

        if (!orderId) {
            trackedOrderId = "";
            stopTrackedOrderRefresh();
            renderTrackResult(null);
            return;
        }

        try {
            const order = await fetchOrderById(orderId);
            trackedOrderId = orderId;
            renderTrackResult(order);
            startTrackedOrderRefresh();
        } catch (error) {
            trackedOrderId = "";
            stopTrackedOrderRefresh();
            renderTrackResult(null);
        }
    }

    async function useLastOrder() {
        const lastOrderId = loadLastOrderId();

        if (!lastOrderId) {
            renderTrackResult(null);
            return;
        }

        getById("track-order-id").value = lastOrderId;
        trackedOrderId = lastOrderId;
        await checkTrackedOrder();
    }

    function startLiveSync() {
        if (!configRefreshTimer) {
            configRefreshTimer = window.setInterval(() => {
                refreshSiteConfig(true);
            }, CONFIG_REFRESH_MS);
        }

        startTrackedOrderRefresh();
    }

    function renderSite() {
        setText("brand-name", siteConfig.brandName);
        setText("brand-subtitle", siteConfig.brandSubtitle);
        setText("hero-tag", siteConfig.heroTag);
        setText("hero-title", siteConfig.heroTitle);
        setText("hero-description", siteConfig.heroDescription);
        setText("payment-phone", siteConfig.paymentPhone);
        setText("payment-name", siteConfig.paymentName);
        setText("notice-text", siteConfig.noticeText);
        setText("notice-subtext", runtimeNotice || siteConfig.noticeSubtext);
        setText("bonus-footnote", siteConfig.packages.bonusFootnote);
        setText("summary-order-id", orderState.latestOrderId || "Will appear after placing order");

        renderFeaturedPackage();
        renderPackageGrid("quick-packages", siteConfig.packages.quick, "No quick packages set yet.");
        renderPackageGrid("main-packages", siteConfig.packages.main, "No main packages set yet.");
        renderPackageGrid("bonus-packages", siteConfig.packages.bonus, "No bonus packages set yet.");
        renderPaymentMethods();
        updateSummary();
    }

    async function bootstrap() {
        renderSite();

        startLiveSync();

        try {
            await refreshSiteConfig(false);
        } catch (error) {
            setRuntimeNotice("Server unavailable. Start server.py to place and track live orders.");
        }

        renderSite();
    }

    document.addEventListener("click", (event) => {
        const priceButton = event.target.closest(".price-option");
        const paymentButton = event.target.closest(".payment-option");

        if (priceButton) {
            const allPackages = getAllPackages();
            const selectedExists = allPackages.some((item) => {
                return item.name === priceButton.dataset.item && item.price === priceButton.dataset.price;
            });

            if (selectedExists) {
                orderState.packageName = priceButton.dataset.item;
                orderState.packagePrice = priceButton.dataset.price;
                clearOrderFeedback();
                updateSummary();
            }
        }

        if (paymentButton) {
            orderState.paymentMethod = paymentButton.dataset.payment;
            clearOrderFeedback();
            updateSummary();
        }
    });

    getById("lookup-form").addEventListener("submit", (event) => {
        event.preventDefault();
        checkID();
    });

    getById("Id").addEventListener("input", handleAccountInputChange);
    getById("Server").addEventListener("input", handleAccountInputChange);
    getById("receipt-file").addEventListener("change", (event) => {
        orderState.receiptFile = event.target.files && event.target.files[0] ? event.target.files[0] : null;
        clearOrderFeedback();
        updateSummary();
    });
    getById("receipt-note").addEventListener("input", (event) => {
        orderState.receiptNote = event.target.value.trim();
        clearOrderFeedback();
        updateSummary();
    });
    getById("order-button").addEventListener("click", placeOrder);
    getById("track-order-button").addEventListener("click", checkTrackedOrder);
    getById("last-order-button").addEventListener("click", useLastOrder);
    getById("track-order-id").addEventListener("input", () => {
        const input = getById("track-order-id");
        const value = input.value.toUpperCase();
        input.value = value;

        if (!value.trim()) {
            trackedOrderId = "";
            stopTrackedOrderRefresh();
            renderTrackResult(null);
            return;
        }

        if (trackedOrderId && trackedOrderId !== value.trim()) {
            trackedOrderId = "";
            stopTrackedOrderRefresh();
        }
    });

    window.addEventListener("focus", () => {
        refreshSiteConfig(true);
        refreshTrackedOrder(true);
    });

    bootstrap();
})();
