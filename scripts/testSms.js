// Load the configured recipient and credentials from .env.
require('dotenv').config();

const { createSmsEthiopiaClient } = require('../services/smsEthiopia');

async function main() {
  const shouldSend = process.argv.includes('--send');
  const hasKey = Boolean(process.env.SMS_ETHIOPIA_API_KEY?.trim());
  const hasUrl = Boolean(process.env.SMS_ETHIOPIA_API_URL?.trim());
  const hasRecipient = Boolean(process.env.SMS_RECIPIENT_NUMBER?.trim());

  if (!shouldSend) {
    console.log('Dry run only: no HTTP request and no SMS sent.');
    console.log(
      `Configuration present — API key: ${hasKey}, URL: ${hasUrl}, recipient: ${hasRecipient}.`
    );
    console.log('Use "node scripts/testSms.js --send" for exactly one test SMS.');
    return;
  }

  if (!hasKey || !hasUrl || !hasRecipient) {
    console.error('Cannot send: configure all three SMS environment variables first.');
    process.exitCode = 1;
    return;
  }

  // This fixed message is sent once to SMS_RECIPIENT_NUMBER only.
  const sendSms = createSmsEthiopiaClient();
  const result = await sendSms(
    'Smart Corridor test SMS. This is a single integration test.'
  );

  console.log(
    JSON.stringify(
      {
        status: result.status,
        providerHttpStatus: result.providerHttpStatus || null,
        providerStatus: result.providerStatus || null,
        providerErrorCode: result.providerErrorCode || null,
        providerMessage: result.providerMessage || null,
        errorCode: result.errorCode || null,
      },
      null,
      2
    )
  );

  if (result.status !== 'accepted') {
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.error('SMS test failed unexpectedly. No credentials were logged.');
  process.exitCode = 1;
});
