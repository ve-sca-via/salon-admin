import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';

/**
 * One picked-but-not-uploaded image for a form: checks it, previews it, and
 * uploads it when the form is saved. The preview URL is freed when replaced.
 */
export const usePendingImage = () => {
  const [pending, setPending] = useState(null); // { file, previewUrl }

  useEffect(() => () => pending && URL.revokeObjectURL(pending.previewUrl), [pending]);

  const pick = (file) => {
    if (!file.type.startsWith('image/')) return toast.error('Please select an image file');
    if (file.size > 5 * 1024 * 1024) return toast.error('Image exceeds the 5MB size limit');
    setPending({ file, previewUrl: URL.createObjectURL(file) });
  };

  /** The uploaded URL, or `current` when nothing new was picked. */
  const upload = async (uploadFile, current) => {
    if (!pending) return current;
    const result = await uploadFile(pending.file).unwrap();
    if (!result?.url) throw new Error('Upload did not return a URL');
    return result.url;
  };

  return { pending, pick, clear: () => setPending(null), upload };
};
