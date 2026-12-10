import React, { useEffect, useRef } from 'react';
import { openFileInNewTab } from '@/src/utils/fileViewer';

interface DocumentViewerModalProps {
    isOpen: boolean;
    onClose: () => void;
    fileUrl?: string | null; // For existing files (URL)
    fileName: string | null;
    fileObject?: File | null; // For newly uploaded files (File object)
    onSendFeedback?: (feedback: string) => void;
    readOnly?: boolean;
    disableDownload?: boolean;
    kegiatanId?: number | null;
    dokumenId?: number | null;
    onDocumentUpdated?: () => void;
    zIndex?: number;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
    isOpen,
    onClose,
    fileUrl,
    fileName,
    fileObject,
}) => {
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!isOpen) return;
        if (!fileUrl && !fileObject) {
            onCloseRef.current();
            return;
        }
        openFileInNewTab(fileUrl, fileName, fileObject);
        onCloseRef.current();
    }, [isOpen, fileUrl, fileName, fileObject]);

    return null;
};
