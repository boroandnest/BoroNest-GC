'use client';

// Picks one image, keeps a local preview URL, and frees it on remove/unmount.
// onUpload receives (previewUrl, file) so the caller can send the file on.
import { useCallback, useEffect, useRef, useState } from 'react';

export function useImageUpload({ onUpload, onRemove } = {}) {
  const previewRef = useRef(null);
  const fileInputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [fileName, setFileName] = useState(null);
  const [file, setFile] = useState(null);

  const handleThumbnailClick = useCallback(() => { fileInputRef.current?.click(); }, []);

  const handleFile = useCallback((picked) => {
    if (!picked) return;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(picked);
    previewRef.current = url;
    setFile(picked); setFileName(picked.name); setPreviewUrl(url);
    onUpload?.(url, picked);
  }, [onUpload]);

  const handleFileChange = useCallback((event) => { handleFile(event.target.files?.[0]); }, [handleFile]);

  const handleRemove = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null); setFileName(null); setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onRemove?.();
  }, [onRemove]);

  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  return { previewUrl, fileName, file, fileInputRef, handleThumbnailClick, handleFile, handleFileChange, handleRemove };
}

export default useImageUpload;
