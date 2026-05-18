// @ts-check
'use strict';

const { WAIT } = require('./constants.js');

/**
 * Registers an EventSource listener in the browser context BEFORE the action
 * that triggers the SSE event. Returns a Promise that resolves with the parsed
 * event data, or rejects after WAIT ms.
 *
 * Usage:
 *   const ssePromise = captureSSEEvent(page, 'plan_generated');
 *   await triggerAction();
 *   const event = await ssePromise;
 *   expect(event.priority).toBe('HIGH');
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} eventName - SSE event name (e.g. 'plan_generated')
 * @param {number} [timeout] - ms to wait before rejecting (default WAIT)
 * @returns {Promise<object>}
 */
function captureSSEEvent(page, eventName, timeout = WAIT) {
  return page.evaluate(
    ({ eventName, timeout }) =>
      new Promise((resolve, reject) => {
        const es = new EventSource('/api/events');
        const timer = setTimeout(() => {
          es.close();
          reject(new Error(`SSE event "${eventName}" not received within ${timeout}ms`));
        }, timeout);

        es.addEventListener(eventName, (e) => {
          clearTimeout(timer);
          es.close();
          try {
            resolve(JSON.parse(e.data));
          } catch {
            reject(new Error(`SSE event "${eventName}" had unparseable data: ${e.data}`));
          }
        });

        es.onerror = () => {
          clearTimeout(timer);
          es.close();
          reject(new Error(`SSE connection error while waiting for "${eventName}"`));
        };
      }),
    { eventName, timeout }
  );
}

module.exports = { captureSSEEvent };
