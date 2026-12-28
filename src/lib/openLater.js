/**
 * Open, in a new tab, a link that has to be fetched first.
 *
 * iOS Safari only lets a page open a tab during the press itself, so
 * `window.open` after an `await` is silently blocked there and the button
 * looks dead. The tab is opened empty during the press and pointed at the link
 * when it arrives. If even that is blocked, the link opens in this tab.
 *
 * Returns the link, or null when there was none.
 */
export async function openLater(getUrl) {
  const tab = window.open('', '_blank');
  try {
    const url = await getUrl();
    if (!url) { tab?.close(); return null; }
    if (tab) { tab.opener = null; tab.location.replace(url); } else window.location.assign(url);
    return url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}
