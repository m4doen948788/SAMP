export interface QafCopyShareOptions {
  title: string;
  url?: string | null;
  fileName?: string | null;
  text?: string | null;
  isFile?: boolean;
}

export interface QafCopyShareResult {
  success: boolean;
  cancelled?: boolean;
  mode?: 'file' | 'link' | 'download' | 'whatsapp';
  message?: string;
}

/**
 * Mengirim salinan file atau tautan melalui Web Share API (Share Sheet OS/PWA: WA, Telegram, Drive, dll)
 * dengan fallback aman untuk browser desktop yang belum mendukung share file.
 */
export const shareCopyViaOs = async ({
  title,
  url,
  fileName,
  text,
  isFile = false,
}: QafCopyShareOptions): Promise<QafCopyShareResult> => {
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  const resolvedUrl = url
    ? url.startsWith('http')
      ? url
      : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`
    : '';
  const shareText = text || title;

  let fetchedBlob: Blob | null = null;
  let resolvedName = fileName || title || 'salinan-dokumen';

  if (isFile && resolvedUrl) {
    try {
      const token = sessionStorage.getItem('token') || localStorage.getItem('token');
      const res = await fetch(resolvedUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) {
          fetchedBlob = await res.blob();
          const urlTail = resolvedUrl.split('?')[0].split('/').pop();
          if (!fileName && urlTail) {
            resolvedName = decodeURIComponent(urlTail);
          }
        }
      }
    } catch {
      // Abaikan error fetch, lanjut ke fallback link
    }
  }

  // 1. Prioritas utama: Share file asli via OS Share Sheet (WhatsApp, Telegram, Gmail, Drive, dll)
  if (fetchedBlob && typeof nav.share === 'function') {
    try {
      const file = new File([fetchedBlob], resolvedName, {
        type: fetchedBlob.type || 'application/octet-stream',
      });
      if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        await nav.share({
          title,
          text: shareText,
          files: [file],
        });
        return { success: true, mode: 'file' };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { success: false, cancelled: true };
      }
      // Jika device gagal share file, lanjut ke share link
    }
  }

  // 2. Fallback: Share link melalui OS Share Sheet
  if (resolvedUrl && typeof nav.share === 'function') {
    try {
      await nav.share({
        title,
        text: shareText,
        url: resolvedUrl,
      });
      return { success: true, mode: 'link' };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { success: false, cancelled: true };
      }
    }
  }

  // 3. Fallback Desktop yang tidak mendukung Web Share API
  if (fetchedBlob) {
    const blobUrl = URL.createObjectURL(fetchedBlob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = resolvedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    return {
      success: true,
      mode: 'download',
      message: 'Browser desktop belum mendukung Share Sheet file — salinan file diunduh.',
    };
  }

  if (resolvedUrl) {
    const waText = encodeURIComponent(`${title}\n${resolvedUrl}`);
    window.open(`https://wa.me/?text=${waText}`, '_blank', 'noopener,noreferrer');
    return { success: true, mode: 'whatsapp' };
  }

  return { success: false, message: 'URL atau file tidak tersedia untuk dikirim.' };
};
