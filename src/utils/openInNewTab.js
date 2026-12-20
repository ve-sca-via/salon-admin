/**
 * Open a link that has to be requested first. The tab is opened before the
 * request, because phones block tabs that open after a wait. Throws an Error
 * with a message for the admin when the tab or the link is refused.
 */
export const openInNewTab = async (getUrl, failureMessage) => {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Your browser blocked the new tab. Allow pop-ups for this site and try again.');
  tab.opener = null; // the document must not be able to reach back into the admin panel
  try {
    const url = await getUrl();
    if (!url) throw new Error('No link returned');
    tab.location.href = url;
  } catch {
    tab.close();
    throw new Error(failureMessage);
  }
};
