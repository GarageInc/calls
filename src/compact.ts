import { useEffect, useState } from 'react';

export const COMPACT_QUERY = '(max-width: 980px)';
export const COARSE_QUERY = '(pointer: coarse)';

export function isCompactViewport() {
  return typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches;
}

export function useCompact() {
  const [compact, setCompact] = useState(isCompactViewport);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const onChange = () => setCompact(media.matches);
    media.addEventListener('change', onChange);
    setCompact(media.matches);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return compact;
}

export function useCameraFlip() {
  const compact = useCompact();
  const [coarse, setCoarse] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(COARSE_QUERY).matches,
  );

  useEffect(() => {
    const media = window.matchMedia(COARSE_QUERY);
    const onChange = () => setCoarse(media.matches);
    media.addEventListener('change', onChange);
    setCoarse(media.matches);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return compact || coarse;
}
