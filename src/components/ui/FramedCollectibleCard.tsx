import React, { useEffect, useRef, useState } from 'react';
import { isImageReady, markImageReady } from '../../utils/imagePreload';

export interface FramedInset {
  top: string;
  right: string;
  bottom: string;
  left: string;
  radius?: string;
}

const DEFAULT_INSET: FramedInset = {
  top: '10%',
  right: '10%',
  bottom: '7.5%',
  left: '10%',
  radius: '6%',
};

interface FramedCollectibleCardProps {
  imageSrc?: string;
  borderImageSrc?: string;
  borderInset?: FramedInset;
  alt: string;
  fallback?: React.ReactNode;
  className?: string;
  imgClassName?: string;
  testId?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

/**
 * Composites any avatar card artwork cleanly inside any transparent WebP margin border
 * while preserving the native 3:4 portrait aspect ratio. Waits until both layers finish
 * loading so the portrait and frame always appear together uniformly with zero pop-in.
 */
export function FramedCollectibleCard({
  imageSrc,
  borderImageSrc,
  borderInset,
  alt,
  fallback,
  className = '',
  imgClassName = '',
  testId,
  loading = 'eager',
  fetchPriority = 'auto',
}: FramedCollectibleCardProps) {
  const inset = borderInset ?? DEFAULT_INSET;
  const artRef = useRef<HTMLImageElement | null>(null);
  const borderRef = useRef<HTMLImageElement | null>(null);

  const [artLoaded, setArtLoaded] = useState(() => !imageSrc || isImageReady(imageSrc));
  const [borderLoaded, setBorderLoaded] = useState(
    () => !borderImageSrc || isImageReady(borderImageSrc)
  );

  // Sync readiness immediately when sources change or are already cached by the browser
  useEffect(() => {
    const artReady =
      !imageSrc ||
      isImageReady(imageSrc) ||
      Boolean(artRef.current?.complete && artRef.current.naturalWidth > 0);
    if (artReady && imageSrc) markImageReady(imageSrc);
    setArtLoaded(artReady);
  }, [imageSrc]);

  useEffect(() => {
    const borderReady =
      !borderImageSrc ||
      isImageReady(borderImageSrc) ||
      Boolean(borderRef.current?.complete && borderRef.current.naturalWidth > 0);
    if (borderReady && borderImageSrc) markImageReady(borderImageSrc);
    setBorderLoaded(borderReady);
  }, [borderImageSrc]);

  const allReady = artLoaded && borderLoaded;

  return (
    <div
      data-testid={testId}
      data-ready={allReady ? 'true' : 'false'}
      className={`relative aspect-[3/4] select-none ${className}`}
      style={
        borderImageSrc
          ? { filter: 'drop-shadow(0 18px 34px rgba(1, 20, 16, 0.72))' }
          : undefined
      }
    >
      {/* Subtle fixed-ratio placeholder shown only while uncached assets finish decoding */}
      {!allReady && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[8%] bg-white/5 border border-white/10 animate-pulse"
        />
      )}

      {/* Both artwork and frame fade in together in lockstep once both are ready */}
      <div
        className={`absolute inset-0 transition-opacity duration-200 ${
          allReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Inner artwork layer clipped tightly behind the border's opaque frame */}
        <div
          className="absolute overflow-hidden flex items-center justify-center"
          style={
            borderImageSrc
              ? {
                  top: inset.top,
                  right: inset.right,
                  bottom: inset.bottom,
                  left: inset.left,
                  borderRadius: inset.radius ?? '6%',
                  background: '#081822',
                }
              : {
                  inset: 0,
                  borderRadius: '18px',
                  background: '#160B00',
                }
          }
        >
          {imageSrc ? (
            <img
              ref={artRef}
              src={imageSrc}
              alt={alt}
              loading={loading}
              decoding="sync"
              fetchPriority={fetchPriority}
              onLoad={() => {
                markImageReady(imageSrc);
                setArtLoaded(true);
              }}
              onError={() => setArtLoaded(true)}
              className={`w-full h-full object-cover object-center ${imgClassName}`}
            />
          ) : (
            fallback
          )}
        </div>

        {/* Outer transparent margin border overlaid seamlessly atop the artwork */}
        {borderImageSrc && (
          <img
            ref={borderRef}
            src={borderImageSrc}
            alt=""
            aria-hidden="true"
            loading={loading}
            decoding="sync"
            fetchPriority={fetchPriority}
            onLoad={() => {
              markImageReady(borderImageSrc);
              setBorderLoaded(true);
            }}
            onError={() => setBorderLoaded(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-contain"
          />
        )}
      </div>
    </div>
  );
}
