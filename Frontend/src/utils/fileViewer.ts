const OFFICE_EXTENSIONS = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);

const STATIC_EXTENSIONS = [
    '.pdf',
    '.doc',
    '.docx',
    '.xls',
    '.xlsx',
    '.ppt',
    '.pptx',
    '.csv',
    '.txt',
    '.jpg',
    '.jpeg',
    '.png',
    '.gif',
    '.webp',
    '.svg',
    '.zip',
    '.rar',
    '.7z',
];

const extractExtension = (value?: string | null): string => {
    if (!value) return '';
    const clean = value.split('?')[0].split('#')[0].replace(/[()]/g, '').trim();
    const match = clean.match(/\.([a-z0-9]+)$/i);
    return match ? match[1].toLowerCase() : '';
};

export const getFileExtension = (
    fileName?: string | null,
    fileUrl?: string | null,
    fileObject?: File | null
): string => {
    return (
        extractExtension(fileName) ||
        extractExtension(fileUrl) ||
        extractExtension(fileObject?.name) ||
        ''
    );
};

export const isOfficeFile = (
    fileName?: string | null,
    fileUrl?: string | null,
    fileObject?: File | null
): boolean => {
    return OFFICE_EXTENSIONS.has(getFileExtension(fileName, fileUrl, fileObject));
};

/**
 * Resolves a file path/URL or File object into a browser-accessible URL.
 */
export const resolveFileUrl = (
    url?: string | null,
    fileObject?: File | null
): string | null => {
    if (fileObject) {
        return URL.createObjectURL(fileObject);
    }
    if (!url) return null;

    const trimmed = url.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
        return trimmed;
    }

    const isHttp = /^https?:\/\//i.test(trimmed);
    const isInternalHost =
        trimmed.includes(':6001') || trimmed.includes('bapperida-ppm.my.id');

    // Preserve external URLs (e.g. Google Drive, external docs, etc.)
    if (isHttp && !isInternalHost) {
        return trimmed;
    }

    let path = trimmed;

    if (isInternalHost) {
        try {
            const parsed = new URL(isHttp ? trimmed : `http://${trimmed}`);
            path = parsed.pathname + parsed.search;
        } catch {
            const match = trimmed.match(/:\d+(.*)/);
            if (match) path = match[1];
        }
    }

    if (!path.startsWith('/')) {
        path = '/' + path;
    }

    path = path.replace(/^\/api\/nayaxa/, '');

    const lowerPath = path.toLowerCase().split('?')[0];
    const isNayaxaOutput =
        lowerPath.startsWith('/export/') ||
        lowerPath.startsWith('/outputs/') ||
        lowerPath.startsWith('/uploads/dashboard/') ||
        lowerPath.startsWith('/uploads/exports/');

    const isStaticFile =
        !isNayaxaOutput &&
        (STATIC_EXTENSIONS.some((ext) => lowerPath.endsWith(ext)) ||
            lowerPath.startsWith('/uploads/') ||
            lowerPath.startsWith('/api/uploads/'));

    if (isStaticFile) {
        return path;
    }

    const nayaxaEngine = import.meta.env.VITE_NAYAXA_API_URL
        ? import.meta.env.VITE_NAYAXA_API_URL.split('/api/')[0]
        : window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1'
          ? `http://${window.location.hostname}:6001`
          : `${window.location.protocol}//${window.location.hostname}:6001`;

    if (
        path.startsWith('/uploads/') &&
        !path.startsWith('/uploads/dashboard/') &&
        !path.startsWith('/uploads/exports/')
    ) {
        const name = path.replace('/uploads/', '');
        path = `/uploads/dashboard/${name}`;
    }

    const nayaxaApiKey =
        import.meta.env.VITE_NAYAXA_API_KEY || 'NAYAXA-BAPPERIDA-8888-9999-XXXX';
    const finalUrl = `${nayaxaEngine}${path}`;
    const separator = finalUrl.includes('?') ? '&' : '?';
    return `${finalUrl}${separator}api_key=${nayaxaApiKey}`;
};

/**
 * Returns the final URL to open in a new tab:
 * - Office files (.doc, .docx, .xls, .xlsx, .ppt, .pptx) -> Microsoft Office Online Viewer
 * - PDF & other files -> direct URL (opens in browser's native PDF viewer / tab)
 */
export const getFileViewerUrl = (
    fileUrl?: string | null,
    fileName?: string | null,
    fileObject?: File | null
): string | null => {
    const resolved = resolveFileUrl(fileUrl, fileObject);
    if (!resolved) return null;

    if (resolved.startsWith('blob:') || resolved.startsWith('data:')) {
        return resolved;
    }

    const ext = getFileExtension(fileName, fileUrl, fileObject);
    if (OFFICE_EXTENSIONS.has(ext)) {
        if (resolved.includes('view.officeapps.live.com')) {
            return resolved;
        }
        const absoluteUrl = /^https?:\/\//i.test(resolved)
            ? resolved
            : new URL(resolved, window.location.origin).href;
        return `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(absoluteUrl)}`;
    }

    return resolved;
};

/**
 * Opens a file in a new browser tab using the appropriate viewer:
 * - PDF: browser's native PDF viewer
 * - Office: Microsoft Office Online Viewer (view.officeapps.live.com)
 * - Others: direct new tab
 */
export const openFileInNewTab = (
    fileUrl?: string | null,
    fileName?: string | null,
    fileObject?: File | null
): boolean => {
    const targetUrl = getFileViewerUrl(fileUrl, fileName, fileObject);
    if (!targetUrl) return false;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    return true;
};
