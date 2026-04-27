export function observePageChanges(onChange: () => void) {
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  const trigger = () => {
    window.clearTimeout((window as Window & { __btObserverTimer?: number }).__btObserverTimer);
    (window as Window & { __btObserverTimer?: number }).__btObserverTimer = window.setTimeout(
      onChange,
      250,
    );
  };

  const observer = new MutationObserver(() => {
    trigger();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  history.pushState = ((...args: Parameters<typeof history.pushState>) => {
    originalPushState(...args);
    trigger();
  }) as typeof history.pushState;

  history.replaceState = ((...args: Parameters<typeof history.replaceState>) => {
    originalReplaceState(...args);
    trigger();
  }) as typeof history.replaceState;

  window.addEventListener('popstate', trigger);

  return () => {
    observer.disconnect();
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener('popstate', trigger);
  };
}
