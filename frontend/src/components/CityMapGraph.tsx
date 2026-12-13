import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle, Map as MapIcon, Sliders, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CityEdge,
  CityNode,
  DispatchEvaluation,
  Incident,
  ResponseUnit,
  UnitStatus,
} from '../types';

interface CityMapGraphProps {
  nodes: CityNode[];
  edges: CityEdge[];
  units: ResponseUnit[];
  incidents: Incident[];
  selectedIncidentId: string | null;
  evaluation: DispatchEvaluation | undefined;
  onSelectIncident: (id: string) => void;
  onToggleEdgeBlock: (edgeId: string, blocked: boolean) => void;
  onUpdateEdgeTraffic: (edgeId: string, multiplier: number) => void;
  onSetUnitStatus: (unitId: string, status: UnitStatus) => void;
}

const DISTRICT_LABELS = [
  { name: 'Westgate Heights (Synthetic)', x: 185, y: 38 },
  { name: 'North Industrial (Synthetic)', x: 645, y: 38 },
  { name: 'Central Civic (Synthetic)', x: 480, y: 355 },
  { name: 'Harbor Logistics (Synthetic)', x: 805, y: 355 },
  { name: 'Southgate District (Synthetic)', x: 185, y: 615 },
];

export const CityMapGraph: React.FC<CityMapGraphProps> = ({
  nodes,
  edges,
  units,
  incidents,
  selectedIncidentId,
  evaluation,
  onSelectIncident,
  onToggleEdgeBlock,
  onUpdateEdgeTraffic,
  onSetUnitStatus,
}) => {
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>('E_N15_N24');
  const [zoom, setZoom] = useState<number>(1);

  const nodeById = useMemo(() => {
    const map = new Map<string, CityNode>();
    for (const node of nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [nodes]);

  const recommendedEdgeSet = useMemo(
    () => new Set(evaluation?.recommendedRoute?.pathEdges ?? []),
    [evaluation],
  );

  const alternativeEdgeSet = useMemo(
    () => new Set(evaluation?.alternativeRoute?.pathEdges ?? []),
    [evaluation],
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  );

  const buildPolylinePoints = (pathNodes: string[] | undefined): string => {
    if (!pathNodes || pathNodes.length < 2) return '';
    return pathNodes
      .map((id) => nodeById.get(id))
      .filter((n): n is CityNode => Boolean(n))
      .map((n) => `${n.x},${n.y}`)
      .join(' ');
  };

  const recommendedPoints = buildPolylinePoints(evaluation?.recommendedRoute?.pathNodes);
  const alternativePoints = buildPolylinePoints(evaluation?.alternativeRoute?.pathNodes);

  return (
    <section className="sr-panel" aria-label="Synthetic City Road Graph">
      <div className="sr-panel-header">
        <h2 className="sr-panel-title">
          <MapIcon size={16} color="#22d3ee" />
          Synthetic City Road Graph ({nodes.length} Nodes · Simulated Weights)
        </h2>
        <div className="sr-header-actions">
          <button
            type="button"
            className="sr-btn sr-btn-sm"
            onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.15) * 100) / 100))}
            title="Zoom in"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="sr-btn sr-btn-sm"
            onClick={() => setZoom((z) => Math.max(0.8, Math.round((z - 0.15) * 100) / 100))}
            title="Zoom out"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="sr-btn sr-btn-sm"
            onClick={() => setZoom(1)}
          >
            Reset View
          </button>
        </div>
      </div>

      <div className="sr-legend">
        <span className="sr-legend-item">
          <svg width="26" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="26" y2="4" stroke="#22d3ee" strokeWidth="4" />
          </svg>
          Recommended Route (Solid)
        </span>
        <span className="sr-legend-item">
          <svg width="26" height="8" aria-hidden="true">
            <line
              x1="0"
              y1="4"
              x2="26"
              y2="4"
              stroke="#f59e0b"
              strokeWidth="3.5"
              strokeDasharray="6 4"
            />
          </svg>
          Alternative Route (Dashed)
        </span>
        <span className="sr-legend-item">
          <svg width="26" height="8" aria-hidden="true">
            <line
              x1="0"
              y1="4"
              x2="26"
              y2="4"
              stroke="#f43f5e"
              strokeWidth="4"
              strokeDasharray="3 3"
            />
          </svg>
          Blocked Road
        </span>
        <span className="sr-legend-item">
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#f43f5e',
              display: 'inline-block',
            }}
          />
          Incident
        </span>
        <span className="sr-legend-item">
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              background: '#10b981',
              display: 'inline-block',
            }}
          />
          Available Unit
        </span>
        <span className="sr-legend-item">
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              background: '#64748b',
              display: 'inline-block',
            }}
          />
          Busy / Out of Service
        </span>
      </div>

      <div className="sr-map-frame">
        <svg
          viewBox="0 0 1000 640"
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 160ms ease',
          }}
          role="img"
          aria-label="Synthetic City Road Network Map"
        >
          {/* Subtle grid backdrop */}
          <defs>
            <pattern id="cityGrid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="rgba(148, 163, 184, 0.06)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="1000" height="640" fill="url(#cityGrid)" />

          {/* District watermarks */}
          {DISTRICT_LABELS.map((d) => (
            <text
              key={d.name}
              x={d.x}
              y={d.y}
              fill="rgba(148, 163, 184, 0.32)"
              fontSize="12"
              fontWeight="700"
              textAnchor="middle"
              letterSpacing="1.2"
            >
              {d.name.toUpperCase()}
            </text>
          ))}

          {/* Base road edges */}
          {edges.map((edge) => {
            const from = nodeById.get(edge.from);
            const to = nodeById.get(edge.to);
            if (!from || !to) return null;

            const isSelected = edge.id === selectedEdgeId;
            const isBlocked = edge.blocked;
            const hasTraffic = !isBlocked && edge.trafficMultiplier > 1.35;
            const onRec = recommendedEdgeSet.has(edge.id);
            const onAlt = alternativeEdgeSet.has(edge.id);

            let stroke = 'rgba(148, 163, 184, 0.28)';
            let strokeWidth = 3;
            if (hasTraffic) {
              stroke = 'rgba(245, 158, 11, 0.55)';
              strokeWidth = 3.5;
            }
            if (isBlocked) {
              stroke = '#f43f5e';
              strokeWidth = 5;
            } else if (isSelected && !onRec && !onAlt) {
              stroke = '#38bdf8';
              strokeWidth = 4;
            }

            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            return (
              <g
                key={edge.id}
                onClick={() => setSelectedEdgeId(edge.id)}
                style={{ cursor: 'pointer' }}
              >
                {/* Invisible wider hit target for easy clicking */}
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="transparent"
                  strokeWidth={14}
                />
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={isBlocked ? '6 5' : undefined}
                  strokeLinecap="round"
                />
                {isBlocked && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x="-24"
                      y="-9"
                      width="48"
                      height="18"
                      rx="4"
                      fill="#881337"
                      stroke="#fb7185"
                      strokeWidth="1.2"
                    />
                    <text
                      x="0"
                      y="3.5"
                      fill="#ffe4e6"
                      fontSize="8.5"
                      fontWeight="800"
                      textAnchor="middle"
                    >
                      BLOCKED
                    </text>
                  </g>
                )}
                {!isBlocked && edge.trafficMultiplier !== 1 && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x="-15"
                      y="-8"
                      width="30"
                      height="16"
                      rx="4"
                      fill="#451a03"
                      stroke="#f59e0b"
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3"
                      fill="#fde68a"
                      fontSize="8.5"
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {edge.trafficMultiplier}x
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Alternative route overlay (dashed) */}
          {alternativePoints && (
            <polyline
              points={alternativePoints}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={4.5}
              strokeDasharray="11 7"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {/* Recommended route overlay (solid) */}
          {recommendedPoints && (
            <polyline
              points={recommendedPoints}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {/* City intersection nodes */}
          {nodes.map((node) => {
            const isTargetIncident = incidents.some(
              (inc) => inc.locationNode === node.id && inc.status !== 'rejected',
            );
            return (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.zoneType === 'station' ? 7 : 5}
                  fill={isTargetIncident ? '#f43f5e' : node.zoneType === 'station' ? '#0f172a' : '#1e293b'}
                  stroke={node.zoneType === 'station' ? '#38bdf8' : '#64748b'}
                  strokeWidth={node.zoneType === 'station' ? 2 : 1.5}
                />
                <text
                  x={node.x}
                  y={node.y - 10}
                  fill="#94a3b8"
                  fontSize="9"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {node.id}
                </text>
              </g>
            );
          })}

          {/* Incident markers */}
          {incidents
            .filter((inc) => inc.status !== 'rejected')
            .map((inc) => {
              const node = nodeById.get(inc.locationNode);
              if (!node) return null;
              const isSelected = inc.id === selectedIncidentId;
              const isReview = inc.status === 'under_review';
              const isDispatched = inc.status === 'dispatched';
              const color = isReview ? '#a855f7' : isDispatched ? '#10b981' : '#f43f5e';

              return (
                <g
                  key={inc.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => onSelectIncident(inc.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <circle
                    r={isSelected ? 22 : 17}
                    fill={color}
                    fillOpacity={0.22}
                    stroke={color}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <polygon points="0,-12 11,8 -11,8" fill={color} stroke="#ffffff" strokeWidth="1.5" />
                  <text
                    x="0"
                    y="4"
                    fill="#ffffff"
                    fontSize="9"
                    fontWeight="800"
                    textAnchor="middle"
                  >
                    !
                  </text>
                  <rect
                    x="-34"
                    y="12"
                    width="68"
                    height="15"
                    rx="4"
                    fill="#020617"
                    stroke={color}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="22.5"
                    fill="#ffffff"
                    fontSize="8.5"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {inc.id} ({inc.type})
                  </text>
                </g>
              );
            })}

          {/* Response unit markers */}
          {units.map((unit) => {
            const node = nodeById.get(unit.locationNode);
            if (!node) return null;

            const fill =
              unit.status === 'available'
                ? '#059669'
                : unit.status === 'busy'
                  ? '#0284c7'
                  : '#475569';
            const border =
              unit.status === 'available'
                ? '#6ee7b7'
                : unit.status === 'busy'
                  ? '#7dd3fc'
                  : '#94a3b8';

            const isRecommended = evaluation?.recommendedUnitId === unit.id;

            return (
              <g key={unit.id} transform={`translate(${node.x}, ${node.y})`}>
                {isRecommended && (
                  <circle
                    r={21}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                )}
                <rect
                  x="-18"
                  y="-12"
                  width="36"
                  height="22"
                  rx="6"
                  fill={fill}
                  stroke={border}
                  strokeWidth={isRecommended ? 2.5 : 1.5}
                />
                <text
                  x="0"
                  y="2.5"
                  fill="#ffffff"
                  fontSize="10"
                  fontWeight="800"
                  textAnchor="middle"
                >
                  {unit.id}
                </text>
                <text
                  x="0"
                  y="20"
                  fill="#cbd5e1"
                  fontSize="8"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {unit.type === 'fire_engine' ? 'FE' : 'AMB'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected road edge control bar */}
      <div className="sr-controls-box">
        <div className="sr-panel-header">
          <span style={{ fontWeight: 600, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sliders size={14} color="#38bdf8" />
            Road Segment Control {selectedEdge ? `— ${selectedEdge.roadName} (${selectedEdge.from} ↔ ${selectedEdge.to})` : '(click any road edge on map)'}
          </span>
          {selectedEdge && (
            <span className="sr-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Base: {selectedEdge.baseTravelTimeSec}s · Traffic: {selectedEdge.trafficMultiplier}x · Effective:{' '}
              {selectedEdge.blocked
                ? 'BLOCKED'
                : `${Math.round(selectedEdge.baseTravelTimeSec * selectedEdge.trafficMultiplier)}s (simulated)`}
            </span>
          )}
        </div>

        {selectedEdge && (
          <div className="sr-controls-row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label htmlFor="traffic-slider" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Traffic Multiplier:
              </label>
              <input
                id="traffic-slider"
                type="range"
                min={0.5}
                max={5}
                step={0.5}
                value={selectedEdge.trafficMultiplier}
                onChange={(e) => onUpdateEdgeTraffic(selectedEdge.id, Number(e.target.value))}
              />
              <span className="sr-mono" style={{ fontSize: 12 }}>
                {selectedEdge.trafficMultiplier.toFixed(1)}x
              </span>
            </div>

            <button
              type="button"
              className={`sr-btn sr-btn-sm ${selectedEdge.blocked ? 'sr-btn-approve' : 'sr-btn-danger'}`}
              onClick={() => onToggleEdgeBlock(selectedEdge.id, !selectedEdge.blocked)}
            >
              {selectedEdge.blocked ? (
                <>
                  <CheckCircle size={13} />
                  Restore Road
                </>
              ) : (
                <>
                  <Ban size={13} />
                  Block Road
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Response Units Quick Status Strip */}
      <div className="sr-controls-box">
        <div style={{ fontWeight: 600, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Wrench size={14} color="#34d399" />
          Synthetic Response Units (Click to toggle Out of Service / Available)
        </div>
        <div className="sr-controls-row">
          {units.map((unit) => (
            <button
              key={unit.id}
              type="button"
              className="sr-btn sr-btn-sm"
              disabled={unit.status === 'busy'}
              onClick={() =>
                onSetUnitStatus(
                  unit.id,
                  unit.status === 'out_of_service' ? 'available' : 'out_of_service',
                )
              }
              title={
                unit.status === 'busy'
                  ? `Unit ${unit.id} is busy (${unit.assignedIncidentId})`
                  : `Toggle ${unit.id} between available and out_of_service`
              }
              style={{
                borderColor:
                  unit.status === 'available'
                    ? 'rgba(16, 185, 129, 0.5)'
                    : unit.status === 'busy'
                      ? 'rgba(56, 189, 248, 0.5)'
                      : 'rgba(244, 63, 94, 0.5)',
              }}
            >
              <span>
                <strong>{unit.id}</strong> ({unit.type === 'fire_engine' ? 'Fire' : 'Amb'} @{' '}
                {unit.locationNode}) — {unit.status.replace(/_/g, ' ')}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
