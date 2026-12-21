import { useEffect, useRef, useState } from 'react';

interface PreloadOptions {
  priority?: 'high' | 'low' | 'auto';
  onLoad?: () => void;
  onError?: () => void;
}

/**
 * Hook to preload images for better LCP performance
 */
export function useImagePreload(src: string, options: PreloadOptions = {}) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const callbacks = useRef(options);
  const priority = options.priority;
  useEffect(() => {
    callbacks.current = options;
  }, [options]);

  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    if (!src) return;

    const img = new Image();
    
    // Set fetchpriority for modern browsers
    if (priority) {
      img.fetchPriority = priority;
    }

    img.onload = () => {
      setIsLoaded(true);
      callbacks.current.onLoad?.();
    };

    img.onerror = () => {
      setHasError(true);
      callbacks.current.onError?.();
    };

    img.src = src;

    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src, priority]);

  return { isLoaded, hasError };
}

/**
 * Hook to preload multiple images in parallel
 */
export function useImagesPreload(sources: string[]) {
  const [loadedCount, setLoadedCount] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  // Image URLs can contain commas. Preserve boundaries across inline array renders.
  const sourceKey = JSON.stringify(sources);
  useEffect(() => {
    const paths: string[] = JSON.parse(sourceKey);
    setLoadedCount(0);
    setErrors([]);
    if (!paths.length) return;

    const images: HTMLImageElement[] = [];

    paths.forEach((src) => {
      const img = new Image();
      
      img.onload = () => {
        setLoadedCount((prev) => prev + 1);
      };

      img.onerror = () => {
        setErrors((prev) => [...prev, src]);
      };

      img.src = src;
      images.push(img);
    });

    return () => {
      images.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, [sourceKey]);

  return {
    loadedCount,
    totalCount: sources.length,
    isComplete: loadedCount + errors.length === sources.length,
    errors,
  };
}

/**
 * Preload critical images on app initialization
 */
export function preloadCriticalImages(imagePaths: string[]) {
  if (typeof window === 'undefined') return;

  imagePaths.forEach((path) => {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = path;
    link.setAttribute('fetchpriority', 'high');
    document.head.appendChild(link);
  });
}
