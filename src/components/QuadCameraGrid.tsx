import {Maximize2} from 'lucide-react';
import {CameraSourceState, CarCameraRole, OpticalParams} from '../types';
import {CAR_CAMERA_SPECS, QUAD_ROLES} from '../constants';
import {AntiFogCanvas} from './AntiFogCanvas';

interface QuadCameraGridProps {
  params: OpticalParams;
  slotSources: Partial<Record<Exclude<CarCameraRole, 'quad'>, CameraSourceState>>;
  onExpandRole: (role: Exclude<CarCameraRole, 'quad'>) => void;
  roundedFrame?: boolean;
}

export function QuadCameraGrid({
  params,
  slotSources,
  onExpandRole,
  roundedFrame = false,
}: QuadCameraGridProps) {
  return (
    <div
      className={`grid h-full w-full grid-cols-2 grid-rows-2 gap-2 overflow-hidden bg-[#050608] p-2 ${
        roundedFrame ? 'rounded-2xl border border-black/10 dark:border-white/10' : ''
      }`}
    >
      {QUAD_ROLES.map((role) => {
        const spec = CAR_CAMERA_SPECS[role];
        const source: CameraSourceState = slotSources[role] ?? {
          type: spec.defaultDemo,
          label: spec.label,
        };

        return (
          <button
            key={role}
            type="button"
            onClick={() => onExpandRole(role)}
            className="group relative h-full min-h-0 w-full overflow-hidden rounded-xl border border-white/10 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <div className="pointer-events-none h-full w-full">
              <AntiFogCanvas
                source={source}
                params={params}
                splitEnabled={false}
                splitPos={0.5}
                onSplitPosChange={() => {}}
                mirror={spec.defaultMirror}
                showGuides={role === 'rear'}
                guideMode={spec.defaultGuideMode}
                zoom={spec.defaultZoom}
                panY={spec.defaultPanY}
                compact
              />
            </div>

            {/* Clean angle overlay label */}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-2.5 pt-7 text-white">
              <div className="min-w-0">
                <div className="truncate font-display text-base font-semibold tracking-wide">
                  {spec.label}
                </div>
                <div className="truncate text-[10px] text-white/70">
                  {source.type === 'camera' ? 'Live Feed' : 'Tap to expand'}
                </div>
              </div>
              <Maximize2 className="h-4 w-4 shrink-0 text-white/75 transition-transform group-hover:scale-110 group-hover:text-amber-400" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
