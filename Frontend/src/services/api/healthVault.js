import { request } from './client';

/**
 * Resize and JPEG-compress image files in the browser (max 1600px, quality 0.82)
 * so mobile camera photos (3-10 MB) shrink to ~200-450 KB and stay well within
 * AWS Lambda / Amplify payload limits while avoiding multipart binary mangling.
 */
async function compressImageToBase64(file, maxDim = 1600, quality = 0.82) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || !file.type?.startsWith('image/')) {
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: file.type || 'image/jpeg',
    };
  }

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode image'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: file.type || 'image/jpeg',
    };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const compressedUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = compressedUrl.indexOf(',');
  return {
    base64: commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl,
    mimeType: 'image/jpeg',
  };
}

export const healthVaultApi = {
  async getMedicalDocuments(params = {}) {
    const query = new URLSearchParams(params).toString();
    const url = `/medical-documents/${query ? `?${query}` : ''}`;
    return request(url);
  },

  async uploadMedicalDocument(formData, lang = null) {
    const targetLang = lang || formData.get('language') || formData.get('target_language');
    const url = `/medical-documents/${targetLang ? `?lang=${targetLang}` : ''}`;

    const fileCandidate = formData.get('original_file') || formData.get('file');
    if (
      fileCandidate &&
      typeof File !== 'undefined' &&
      (fileCandidate instanceof File || fileCandidate instanceof Blob) &&
      (!fileCandidate.type || fileCandidate.type.startsWith('image/'))
    ) {
      try {
        const { base64, mimeType } = await compressImageToBase64(fileCandidate);
        const jsonBody = {
          image_base64: base64,
          image_mime_type: mimeType,
        };
        for (const [key, value] of formData.entries()) {
          if (key !== 'original_file' && key !== 'file' && typeof value === 'string') {
            jsonBody[key] = value;
          }
        }
        if (!jsonBody.title && fileCandidate.name) {
          jsonBody.title = fileCandidate.name;
        }
        return request(url, {
          method: 'POST',
          body: JSON.stringify(jsonBody),
        });
      } catch (compressErr) {
        console.warn('Client image compression fallback to multipart:', compressErr);
      }
    }

    return request(url, {
      method: 'POST',
      body: formData,
    });
  },

  async deleteMedicalDocument(docId) {
    return request(`/medical-documents/${docId}/`, {
      method: 'DELETE',
    });
  },
};
