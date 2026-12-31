const assert = require('node:assert/strict');
const test = require('node:test');
const { createSmsEthiopiaClient } = require('../services/smsEthiopia');

const testEnv = {
  SMS_ETHIOPIA_API_KEY: 'test-secret-key',
  SMS_ETHIOPIA_API_URL: 'https://smsethiopia.com/api/sms/send',
  SMS_RECIPIENT_NUMBER: '251911234567',
};

test('sends one documented JSON request and reports accepted, not delivered', async () => {
  let request;
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ status: 'success', message: 'Accepted Successfully' }),
      };
    },
  });

  const result = await sendSms('Test-only notification text');

  assert.equal(request.url, testEnv.SMS_ETHIOPIA_API_URL);
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.KEY, testEnv.SMS_ETHIOPIA_API_KEY);
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  const requestBody = JSON.parse(request.options.body);
  assert.deepEqual(Object.keys(requestBody).sort(), ['msisdn', 'text']);
  assert.deepEqual(requestBody, {
    msisdn: testEnv.SMS_RECIPIENT_NUMBER,
    text: 'Test-only notification text',
  });
  assert.equal(result.status, 'accepted');
  assert.equal(result.providerMessage, 'Accepted Successfully');
  assert.notEqual(result.status, 'delivered');
});

test('reports unsuccessful provider responses as failed', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ status: 'error', message: 'Rejected' }),
    }),
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'provider_rejected');
});

test('reports a non-success HTTP status as failed', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async () => ({
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ status: 'error' }),
    }),
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'http_error');
  assert.equal(result.providerHttpStatus, 503);
});

test('preserves a provider JSON error message and code without secrets', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({
        status: 'error',
        code: 'INVALID_MSISDN',
        message: `Invalid number for ${testEnv.SMS_RECIPIENT_NUMBER}; key ${testEnv.SMS_ETHIOPIA_API_KEY}`,
      }),
    }),
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.providerHttpStatus, 400);
  assert.equal(result.providerStatus, 'error');
  assert.equal(result.providerErrorCode, 'INVALID_MSISDN');
  assert.equal(result.providerMessage.includes(testEnv.SMS_ETHIOPIA_API_KEY), false);
  assert.equal(result.providerMessage.includes(testEnv.SMS_RECIPIENT_NUMBER), false);
  assert.match(result.providerMessage, /\[phone redacted\]/);
});

test('reports a non-JSON provider error body safely', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async () => ({
      ok: false,
      status: 400,
      text: async () => 'Bad request: invalid msisdn',
    }),
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.providerMessage, 'Bad request: invalid msisdn');
});

test('reports a request timeout as failed', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    timeoutMs: 5,
    fetchImpl: async (_url, options) =>
      new Promise((_resolve, reject) => {
        options.signal.addEventListener(
          'abort',
          () => reject(new Error('aborted')),
          { once: true }
        );
      }),
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'timeout');
});

test('reports a network failure without throwing or exposing credentials', async () => {
  const sendSms = createSmsEthiopiaClient({
    env: testEnv,
    fetchImpl: async () => {
      throw new Error(`request failed with ${testEnv.SMS_ETHIOPIA_API_KEY}`);
    },
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'network_error');
  assert.equal(JSON.stringify(result).includes(testEnv.SMS_ETHIOPIA_API_KEY), false);
});

test('does not call fetch when SMS configuration is incomplete', async () => {
  let called = false;
  const sendSms = createSmsEthiopiaClient({
    env: {},
    fetchImpl: async () => {
      called = true;
    },
  });

  const result = await sendSms('Test-only notification text');
  assert.equal(called, false);
  assert.equal(result.status, 'failed');
  assert.equal(result.errorCode, 'configuration_missing');
});
