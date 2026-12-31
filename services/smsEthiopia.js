// Load .env when this service is used directly from the test command.
require('dotenv').config();

const DEFAULT_TIMEOUT_MS = 10000;

function readStringField(object, field) {
  const value = object?.[field];
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : null;
}

// Remove configured secrets before provider text can reach logs or CLI output.
function sanitizeProviderText(value, apiKey, recipient) {
  if (typeof value !== 'string') {
    return null;
  }

  let safeText = value;
  if (apiKey) {
    safeText = safeText.replaceAll(apiKey, '[redacted]');
  }
  if (recipient) {
    safeText = safeText.replaceAll(recipient, '[phone redacted]');
    const digitsOnlyRecipient = recipient.replace(/\D/g, '');
    if (digitsOnlyRecipient.length >= 7) {
      safeText = safeText.replaceAll(digitsOnlyRecipient, '[phone redacted]');
      const localEthiopianNumber = digitsOnlyRecipient.startsWith('251')
        ? `0${digitsOnlyRecipient.slice(3)}`
        : null;
      if (localEthiopianNumber) {
        safeText = safeText.replaceAll(localEthiopianNumber, '[phone redacted]');
      }
    }
  }
  return safeText.slice(0, 300);
}

// Build a sender so tests can provide a fake fetch function without sending SMS.
function createSmsEthiopiaClient({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  return async function sendSms(text) {
    const apiKey = env.SMS_ETHIOPIA_API_KEY?.trim();
    const apiUrl = env.SMS_ETHIOPIA_API_URL?.trim();
    const recipient = env.SMS_RECIPIENT_NUMBER?.trim();

    if (!apiKey || !apiUrl || !recipient || typeof fetchImpl !== 'function') {
      return { status: 'failed', errorCode: 'configuration_missing' };
    }

    let endpoint;
    try {
      endpoint = new URL(apiUrl);
      if (endpoint.protocol !== 'https:') {
        return { status: 'failed', errorCode: 'invalid_endpoint' };
      }
    } catch (_) {
      return { status: 'failed', errorCode: 'invalid_endpoint' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          KEY: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ msisdn: recipient, text }),
        signal: controller.signal,
      });

      let responseText = '';
      let providerBody = {};
      try {
        responseText = await response.text();
        providerBody = JSON.parse(responseText);
      } catch (_) {
        // Keep plain-text errors useful without trusting them as success.
      }

      const providerStatus = readStringField(providerBody, 'status');
      const providerAccepted =
        providerBody.status === 'success' || providerBody.sent === true;
      const nestedError =
        providerBody.error && typeof providerBody.error === 'object'
          ? providerBody.error
          : null;
      const providerErrorCode =
        readStringField(providerBody, 'error_code') ||
        readStringField(providerBody, 'errorCode') ||
        readStringField(providerBody, 'code') ||
        readStringField(nestedError, 'code');
      const providerMessage =
        readStringField(providerBody, 'message') ||
        readStringField(providerBody, 'description') ||
        readStringField(nestedError, 'message') ||
        (typeof providerBody.error === 'string' ? providerBody.error : null) ||
        responseText;
      const safeProviderMessage = sanitizeProviderText(
        providerMessage,
        apiKey,
        recipient
      );

      // Provider acceptance is not the same as confirmed delivery.
      if (response.ok && providerAccepted) {
        return {
          status: 'accepted',
          providerHttpStatus: response.status,
          providerStatus: providerStatus || 'sent',
          providerMessage: safeProviderMessage,
        };
      }

      return {
        status: 'failed',
        errorCode: response.ok ? 'provider_rejected' : 'http_error',
        providerHttpStatus: response.status,
        providerStatus,
        providerErrorCode: sanitizeProviderText(providerErrorCode, apiKey, recipient),
        providerMessage: safeProviderMessage,
      };
    } catch (_) {
      return {
        status: 'failed',
        errorCode: controller.signal.aborted ? 'timeout' : 'network_error',
      };
    } finally {
      clearTimeout(timeout);
    }
  };
}

const sendSms = createSmsEthiopiaClient();

module.exports = { createSmsEthiopiaClient, sendSms };
