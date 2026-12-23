import { useEffect, useRef, useState } from 'react';
import type { ImgHTMLAttributes } from 'react';
import {
  isImageAlreadyLoaded,
  markImageFailed,
  markImageLoaded,
  markSmartImageVisible,
  registerSmartImage,
  unregisterSmartImage,
} from '../utils/progressiveImages';

interface SmartImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'loading'> {
  src: string;
  alt: string;
}

/**
 * Smart progressive image component:
 * 1. Immediately loads when entering the viewport (or when prioritized, e.g. lightbox neighbors).
 * 2. When the user pauses on a page, quietly preloads off-screen images one by one in the background.
 * 3. If the user scrolls to an unloaded image, that image jumps to the front of the queue right away.
 * 4. Preserves identical layout dimensions and error fallback callbacks.
 */
export function SmartImage({
  src,
  alt,
  className = '',
  referrerPolicy,
  onLoad,
  onError,
  decoding = 'async',
  ...rest
}: SmartImageProps) {
  const placeholderRef = useRef<HTMLSpanElement | null>(null);
  const entryIdRef = useRef<number | null>(null);

  const [shouldLoad, setShouldLoad] = useState<boolean>(() => isImageAlreadyLoaded(src));
  const [isLoaded, setIsLoaded] = useState<boolean>(() => isImageAlreadyLoaded(src));

  useEffect(() => {
    const alreadyCached = isImageAlreadyLoaded(src);
    setShouldLoad(alreadyCached);
    setIsLoaded(alreadyCached);

    const id = registerSmartImage(src, referrerPolicy, () => {
      setShouldLoad(true);
      if (isImageAlreadyLoaded(src)) {
        setIsLoaded(true);
      }
    });
    entryIdRef.current = id;

    if (alreadyCached) {
      return () => {
        unregisterSmartImage(id);
        entryIdRef.current = null;
      };
    }

    const node = placeholderRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      markSmartImageVisible(id);
      return () => {
        unregisterSmartImage(id);
        entryIdRef.current = null;
      };
    }

    const observer = new IntersectionObserver(
      (obsEntries) => {
        if (obsEntries.some((entry) => entry.isIntersecting)) {
          markSmartImageVisible(id);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      unregisterSmartImage(id);
      entryIdRef.current = null;
    };
  }, [src, referrerPolicy]);

  if (!shouldLoad) {
    return (
      <span
        ref={placeholderRef}
        aria-label={alt}
        role="img"
        className={`block ${className} opacity-0`}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding={decoding}
      referrerPolicy={referrerPolicy}
      onLoad={(e) => {
        if (entryIdRef.current !== null) {
          markImageLoaded(entryIdRef.current, src);
        }
        setIsLoaded(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        if (entryIdRef.current !== null) {
          markImageFailed(entryIdRef.current, src);
        }
        onError?.(e);
      }}
      className={`${className} transition-opacity duration-200 ${
        isLoaded ? 'opacity-100' : 'opacity-0'
      }`}
      {...rest}
    />
  );
}
