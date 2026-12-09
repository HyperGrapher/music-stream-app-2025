"use client";

import { useEffect, useState } from "react";

/** An object URL for `file`, revoked when the file changes or the component unmounts (BUG-13). */
export function useObjectUrl(file: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    // An external resource handed to React state; the cleanup below releases it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return file ? url : undefined;
}
