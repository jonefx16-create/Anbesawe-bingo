'use strict';

// URL shown in admin and pasted into the SMS Forwarder app (WebServer).
const SMS_WEBHOOK_PATH = '/api/webhook/android-sms-AMAR04';
// Older copies of the admin help text told people to use this path.
const SMS_WEBHOOK_LEGACY_PATH = '/api/webhook/android-sms-Tside04';
const SMS_WEBHOOK_PATHS = [SMS_WEBHOOK_PATH, SMS_WEBHOOK_LEGACY_PATH];

// SmsForwarder (pppscn) default form/query field is `content`.
// `message` and `text` are the fields this server already documented.
const MESSAGE_KEYS = ['message', 'text', 'content', 'msg', 'sms', 'org_content', 'body'];

function smsForwarderWebhookUrl(webUrl, secret) {
    const base = String(webUrl || '').replace(/\/$/, '');
    return base + SMS_WEBHOOK_PATH + '?secret=' + encodeURIComponent(String(secret == null ? '' : secret));
}

function asRecord(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Buffer.isBuffer(value)) return {};
    return value;
}

function firstFilled(record) {
    if (!record) return '';
    for (let i = 0; i < MESSAGE_KEYS.length; i++) {
        const value = record[MESSAGE_KEYS[i]];
        if (typeof value === 'string' && value.trim()) return value;
        if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    }
    return '';
}

function parseLooseBody(body) {
    if (body == null) return {};
    if (typeof body === 'object') return asRecord(body);
    if (typeof body !== 'string') return {};
    const trimmed = body.trim();
    if (!trimmed) return {};
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
        try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object') return asRecord(parsed);
        } catch (e) { /* not JSON */ }
    }
    if (trimmed.indexOf('=') !== -1) {
        const params = new URLSearchParams(trimmed);
        const obj = {};
        let matched = false;
        params.forEach((value, key) => {
            if (MESSAGE_KEYS.indexOf(key) !== -1 || key === 'secret' || key === 'from') matched = true;
            if (obj[key] == null) obj[key] = value;
        });
        if (matched) return obj;
    }
    return { message: trimmed };
}

function extractForwardedSms(query, body) {
    const fromQuery = firstFilled(asRecord(query));
    if (fromQuery) return fromQuery;
    return firstFilled(parseLooseBody(body));
}

function extractWebhookSecret(query, body, headers) {
    const q = asRecord(query);
    if (typeof q.secret === 'string' && q.secret) return q.secret;
    const parsed = parseLooseBody(body);
    if (typeof parsed.secret === 'string' && parsed.secret) return parsed.secret;
    const h = headers && typeof headers === 'object' ? headers : {};
    const header = h['x-webhook-secret'] || h['x-secret'];
    if (typeof header === 'string' && header) return header;
    if (Array.isArray(header) && typeof header[0] === 'string') return header[0];
    return '';
}

function createHandler(options) {
    const expected = options && options.secret;
    const onSms = options && options.onSms;
    const isReceiving = options.isReceivingBankSms;
    const isSending = options.isOutboundBankSms;
    const readTxRef = options.getTxRef;
    const readAmount = options.getBankAmount;

    return async function smsWebhook(req, res) {
        try {
            const secret = extractWebhookSecret(req.query, req.body, req.headers);
            if (secret !== expected) return res.status(401).json({ error: 'Unauthorized' });

            const message = extractForwardedSms(req.query, req.body);
            if (!message) return res.json({ success: false, msg: 'Empty message' });

            if (!isReceiving(message) || isSending(message)) {
                return res.json({ success: false, msg: 'Not a receiving message' });
            }

            const txRef = readTxRef(message);
            const amount = readAmount(message);
            if (!(amount > 0) || !txRef) return res.json({ success: false, msg: 'Invalid TxRef or Amount' });

            await onSms({ message: message, txRef: txRef, amount: amount });
            res.json({ success: true, amount: amount, txRef: txRef });
        } catch (e) {
            res.status(500).json({ error: 'Server Error' });
        }
    };
}

module.exports = {
    SMS_WEBHOOK_PATH,
    SMS_WEBHOOK_LEGACY_PATH,
    SMS_WEBHOOK_PATHS,
    smsForwarderWebhookUrl,
    extractForwardedSms,
    extractWebhookSecret,
    createHandler
};
