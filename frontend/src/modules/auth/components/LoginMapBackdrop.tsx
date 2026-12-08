import React, { Component, Suspense, useCallback, useState } from 'react';
import { CANTEIROS_DATA } from '../../olericultura/data/horticulturaData';

const LazyTerrariumMap = React.lazy(() =>
  import('../../olericultura/components/TerrariumMap').then((module) => ({
    default: module.TerrariumMap,
  }))
);

interface MapErrorBoundaryState {
  hasError: boolean;
}

class MapErrorBoundary extends Component<
  { children: React.ReactNode },
  MapErrorBoundaryState
> {
  state: MapErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): MapErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const noopSelect = () => {};

/**
 * Renderiza o mapa 3D real do Terrarium (Three.js) em modo ambiente não interativo
 * como protagonista visual da tela de login, com carregamento assíncrono e fallback
 * gracioso para ambientes sem suporte a WebGL.
 */
export const LoginMapBackdrop: React.FC = () => {
  const [isMapReady, setIsMapReady] = useState(false);
  const canRenderWebGL =
    typeof window !== 'undefined' && typeof WebGLRenderingContext !== 'undefined';

  const handleReady = useCallback(() => {
    setIsMapReady(true);
  }, []);

  return (
    <div
      data-testid="login-map-backdrop"
      className="relative h-full w-full overflow-hidden bg-[#f4f1e7]"
    >
      {/* Base tonal quente do Terrarium enquanto o WebGL inicializa ou em fallback */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_42%,rgba(220,232,200,0.75),transparent_58%),radial-gradient(circle_at_75%_78%,rgba(230,222,200,0.75),transparent_55%)]"
      />

      {canRenderWebGL && (
        <MapErrorBoundary>
          <Suspense fallback={null}>
            <div
              className={`h-full w-full transition-opacity duration-700 ease-out ${
                isMapReady ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <LazyTerrariumMap
                selectedCanteiroId={null}
                onSelectCanteiro={noopSelect}
                canteiros={CANTEIROS_DATA}
                ambientMode
                onReady={handleReady}
              />
            </div>
          </Suspense>
        </MapErrorBoundary>
      )}
    </div>
  );
};
