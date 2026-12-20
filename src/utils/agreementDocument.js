import axios from 'axios';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';

/** Storage path of an agreement document, from either a full URL or a path. */
const extractStoragePath = (urlOrPath) => {
  if (!urlOrPath.startsWith('http')) return urlOrPath;
  try {
    const parts = new URL(urlOrPath).pathname.split('/');
    const bucket = parts.indexOf('salon-agreement');
    if (bucket !== -1) return parts.slice(bucket + 1).join('/');
  } catch {
    // Not a valid URL: let the server decide what to do with it.
  }
  return urlOrPath;
};

const getSignedUrl = async (pathOrUrl) => {
  const response = await axios.get(`${BACKEND_URL}/api/v1/upload/agreement-document/signed-url`, {
    params: { path: extractStoragePath(pathOrUrl) },
    headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` },
  });
  return response.data.signedUrl;
};

/**
 * Open a salon's agreement in a new tab. The tab is opened before the signed
 * link is requested, because phones block tabs that open after a wait.
 */
export const openAgreementDocument = async (pathOrUrl) => {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Your browser blocked the new tab. Allow pop-ups for this site and try again.');
  tab.opener = null; // the document must not be able to reach back into the admin panel
  try {
    tab.location.href = await getSignedUrl(pathOrUrl);
  } catch {
    tab.close();
    throw new Error('Failed to load agreement document');
  }
};
