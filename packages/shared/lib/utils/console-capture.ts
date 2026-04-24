/**
 * Console capture for main-world injection.
 *
 * Chrome content scripts run in an isolated JS context — they share the DOM
 * but have a separate window/console. To capture host page console.error/warn,
 * we inject an inline <script> into the page's main world.
 *
 * Communication back to content scripts uses custom DOM events.
 */

/** Retrieve captured console errors from the main-world script via DOM events */
export const getConsoleErrors = (): Promise<Array<{ level: 'error' | 'warn'; message: string; timestamp: number }>> =>
  new Promise(resolve => {
    const nonce = (window as unknown as { __virNonce?: string }).__virNonce ?? '';
    const suffix = nonce ? `-${nonce}` : '';
    const requestEventName = `vir-request-console-errors${suffix}`;
    const responseEventName = `vir-console-errors${suffix}`;

    const timeout = setTimeout(() => {
      resolve([]);
    }, 500);

    const handler = (event: Event) => {
      clearTimeout(timeout);
      document.removeEventListener(responseEventName, handler);
      try {
        const data = JSON.parse((event as CustomEvent).detail);
        resolve(Array.isArray(data) ? data : []);
      } catch {
        resolve([]);
      }
    };

    document.addEventListener(responseEventName, handler);
    document.dispatchEvent(new CustomEvent(requestEventName));
  });
