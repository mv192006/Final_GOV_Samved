
import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowRight, Layers, Globe, ArrowLeft, ZoomIn, ZoomOut, Maximize2, Activity, TrendingUp, AlertOctagon,
  Users
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import * as d3 from 'd3';
import { CITIES, DISTRICTS, DISTRICT_TRENDS } from '../mockData';
import maharashtraGeoJSON from '../maharashtra.json';

interface MapPageProps {
  onSelectCity: (id: string) => void;
}

type MapLevel = 'state' | 'district';

const MapPage: React.FC<MapPageProps> = ({ onSelectCity }) => {
  const [mapLevel, setMapLevel] = useState<MapLevel>('state');
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  // ViewBox State for robust Zoom/Pan
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, width: 800, height: 600 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);

  // Dynamic District Mesh Connections
  const DISTRICT_CONNECTIONS: Record<string, string[][]> = {
    'solapur': [
      ['karmala', 'madha'],
      ['madha', 'barshi'],
      ['madha', 'mohol'],
      ['mohol', 'barshi'],
      ['mohol', 'solapur-city'],
      ['malshiras', 'pandharpur'],
      ['malshiras', 'madha'],
      ['pandharpur', 'sangola'],
      ['pandharpur', 'solapur-city'],
      ['solapur-city', 'akkalkot'],
      ['karmala', 'malshiras'],
    ],
    'pune': [
      ['pune-city', 'lonavala'],
      ['pune-city', 'saswad'],
      ['pune-city', 'shirur'],
      ['shirur', 'daund'],
      ['daund', 'baramati'],
      ['baramati', 'indapur'],
      ['saswad', 'baramati'],
    ],
    'mumbai': [
      ['south-mumbai', 'dadar'],
      ['dadar', 'bandra'],
      ['dadar', 'ghatkopar'],
      ['bandra', 'andheri'],
      ['andheri', 'borivali'],
      ['ghatkopar', 'thane-city'],
      ['andheri', 'ghatkopar'], // Cross connection
    ],
    'nashik': [
      ['nashik-city', 'trimbak'],
      ['nashik-city', 'igatpuri'],
      ['nashik-city', 'sinnar'],
      ['nashik-city', 'niphad'],
      ['niphad', 'malegaon'],
      ['niphad', 'yeola'],
      ['sinnar', 'yeola'],
    ],
    'sangli': [
      ['sangli-city', 'miraj'],
      ['sangli-city', 'tasgaon'],
      ['sangli-city', 'islampur'],
      ['tasgaon', 'vita'],
      ['tasgaon', 'palus'],
      ['palus', 'islampur'],
    ]
  };

  const getCityPos = (id: string) => {
    const city = CITIES.find(c => c.id === id);
    return city?.coordinates || { x: 0, y: 0 };
  };

  const getDistrictPos = (id: string) => {
    const district = DISTRICTS.find(d => d.id === id);
    return district?.coordinates || { x: 0, y: 0 };
  };

  const getStatusColor = (risk: string) => {
    switch (risk) {
      case 'High': return '#f43f5e';
      case 'Moderate': return '#f59e0b';
      default: return '#10b981';
    }
  };

  // D3 Projection Logic
  const { pathGenerator, projection } = useMemo(() => {
    // Create a projection fitting the GeoJSON to a standard size
    const width = 800;
    const height = 600;

    // Fit the projection to the GeoJSON features
    const projection = d3.geoMercator()
      .fitSize([width, height], maharashtraGeoJSON as any);

    const pathGenerator = d3.geoPath().projection(projection);

    return { pathGenerator, projection };
  }, []);

  // Initialize ViewBox based on projection
  useEffect(() => {
    // Ensure the initial viewbox covers the generated map
    setViewBox({ x: 0, y: 0, width: 800, height: 600 });
  }, []);

  // Zoom Logic - ViewBox based
  const handleBackToState = () => {
    setMapLevel('state');
    setSelectedDistrict(null);
    setHoveredItem(null);
    // Reset view
    setViewBox({ x: 0, y: 0, width: 800, height: 600 });
  };

  const handleZoom = (factor: number) => {
    setViewBox(prev => {
      const newWidth = prev.width * factor;
      const newHeight = prev.height * factor;

      // Limit zoom
      if (newWidth < 20) return prev; // Max zoom in (Deep zoom for districts)
      if (newWidth > 2000) return prev; // Max zoom out

      // Keep center stable
      const centerX = prev.x + prev.width / 2;
      const centerY = prev.y + prev.height / 2;

      return {
        x: centerX - newWidth / 2,
        y: centerY - newHeight / 2,
        width: newWidth,
        height: newHeight
      };
    });
  };

  const handleZoomIn = () => handleZoom(0.8);
  const handleZoomOut = () => handleZoom(1.25);

  const handleResetZoom = () => {
    setViewBox({ x: 0, y: 0, width: 800, height: 600 });
  };

  const handleDistrictClick = (districtId: string) => {
    setSelectedDistrict(districtId);
    setMapLevel('district');
    setHoveredItem(null);

    // Zoom into the district's cities
    const cities = CITIES.filter(c => c.districtId === districtId);

    if (cities.length > 0) {
      // Calculate bounding box
      const xs = cities.map(c => c.coordinates.x);
      const ys = cities.map(c => c.coordinates.y);

      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);

      // Add padding (approx 20% margin)
      const padding = 20;
      let width = (maxX - minX) + padding * 2;
      let height = (maxY - minY) + padding * 2;

      // Enforce 4:3 aspect ratio (800/600 = 1.33)
      const aspectRatio = 800 / 600;

      if (width / height > aspectRatio) {
        // Width is the constraint, adjust height
        height = width / aspectRatio;
      } else {
        // Height is the constraint, adjust width
        width = height * aspectRatio;
      }

      // Center the view
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;

      setViewBox({
        x: centerX - width / 2,
        y: centerY - height / 2,
        width: width,
        height: height
      });
    } else {
      // Fallback if no cities (e.g., just center on 50,50 with zoom)
      setViewBox({ x: 0, y: 0, width: 100, height: 75 });
    }
  };

  // Handle wheel for zoom (Native listener to prevent page scroll)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const handleWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.05 : 0.95;
      handleZoom(factor);
    };

    svgEl.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', handleWheelNative);
    };
  }, [viewBox.width]);


  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging) {
      e.preventDefault();
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setDragStart({ x: e.clientX, y: e.clientY });

      // Convert px to svg units
      if (svgRef.current) {
        const { clientWidth } = svgRef.current;
        // viewBox width / pixel width = units per pixel
        const scale = viewBox.width / clientWidth;
        const sensitivity = 1.0;

        setViewBox(prev => ({
          ...prev,
          x: prev.x - dx * scale * sensitivity,
          y: prev.y - dy * scale * sensitivity
        }));
      }
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Determine what to display based on map level
  const currentData = mapLevel === 'state'
    ? DISTRICTS.find(d => d.id === hoveredItem)
    : CITIES.find(c => c.id === hoveredItem);

  const selectedDistrictData = selectedDistrict ? DISTRICTS.find(d => d.id === selectedDistrict) : null;

  // Derive zoom level for display and stroke width
  const zoomPercent = Math.round(100 * (800 / viewBox.width));
  const invZoom = viewBox.width / 800;

  return (
    <div className={`relative w-full ${mapLevel === 'district' ? 'h-full min-h-[85vh] overflow-y-auto' : 'h-[85vh] overflow-hidden'} bg-white rounded-[3rem] border border-slate-200 shadow-2xl animate-in fade-in duration-1000`}>
      <div className="fixed inset-0 opacity-[0.03] pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/grid.png')]"></div>

      {/* District Detail View Header & Trends */}
      {mapLevel === 'district' && selectedDistrictData && (
        <div className="relative z-20 p-8 space-y-8 bg-white/50 backdrop-blur-sm">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button
                onClick={handleBackToState}
                className="p-3 bg-slate-900 text-white rounded-2xl hover:bg-indigo-600 transition-all shadow-xl group"
              >
                <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
              </button>
              <div>
                <h2 className="text-3xl font-black text-slate-800 uppercase tracking-tight">{selectedDistrictData.name} District</h2>
                <p className="text-slate-500 font-bold tracking-wide text-sm">Real-time epidemiological surveillance</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="bg-white px-6 py-3 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-3">
                <Users className="text-indigo-500" size={20} />
                <div>
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Active Cases</p>
                  <p className="text-xl font-black text-slate-800">{selectedDistrictData.totalCases.toLocaleString()}</p>
                </div>
              </div>
              <div className="bg-white px-6 py-3 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-3">
                <Activity className="text-rose-500" size={20} />
                <div>
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Risk Level</p>
                  <p className={`text-xl font-black ${selectedDistrictData.risk === 'High' ? 'text-rose-500' : selectedDistrictData.risk === 'Moderate' ? 'text-amber-500' : 'text-emerald-500'}`}>{selectedDistrictData.risk.toUpperCase()}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Trends Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-lg">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-2">
                  <TrendingUp size={18} className="text-indigo-600" />
                  <h3 className="text-sm font-black text-slate-700 uppercase tracking-widest">Weekly Disease Trend</h3>
                </div>
                <span className="text-xs font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-lg">Last 7 Days</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={DISTRICT_TRENDS}>
                    <defs>
                      <linearGradient id="colorFever" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorDengue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }} />
                    <RechartsTooltip
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 'bold' }}
                    />
                    <Area type="monotone" dataKey="fever" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorFever)" />
                    <Area type="monotone" dataKey="dengue" stroke="#f43f5e" strokeWidth={3} fillOpacity={1} fill="url(#colorDengue)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-8 rounded-[2rem] shadow-lg text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 p-32 bg-indigo-500 rounded-full blur-[100px] opacity-20"></div>
              <div className="relative z-10">
                <div className="flex items-center space-x-3 mb-8">
                  <AlertOctagon className="text-amber-400" />
                  <h3 className="text-sm font-black text-slate-300 uppercase tracking-widest">Key Insights</h3>
                </div>
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Dominant Strain</p>
                    <p className="text-3xl font-black text-white">Dengue Type-2</p>
                    <p className="text-sm text-slate-400 mt-2">Active transmission clusters identified in 3 zones.</p>
                  </div>
                  <div className="w-full h-px bg-white/10"></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Growth Rate</p>
                      <p className="text-xl font-black text-emerald-400">-12% ▼</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Hospitals Full</p>
                      <p className="text-xl font-black text-amber-400">2 / 14</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 pt-4">
            <div className="w-2 h-2 rounded-full bg-slate-300"></div>
            <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Scroll down for Geospatial View</p>
          </div>
        </div>
      )}



      <div className={`relative w-full ${mapLevel === 'district' ? 'h-[600px] border-t border-slate-100' : 'h-full'}`}>
        {/* Zoom Controls - Stay Top Right */}
        <div className="absolute top-10 right-10 z-30 flex flex-col gap-3">
          <button
            onClick={handleZoomIn}
            className="p-4 bg-white/90 backdrop-blur-xl border border-slate-200 rounded-2xl hover:bg-indigo-50 transition-all shadow-xl hover:shadow-2xl group"
            title="Zoom In"
          >
            <ZoomIn size={20} className="text-slate-700 group-hover:text-indigo-600" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-4 bg-white/90 backdrop-blur-xl border border-slate-200 rounded-2xl hover:bg-indigo-50 transition-all shadow-xl hover:shadow-2xl group"
            title="Zoom Out"
          >
            <ZoomOut size={20} className="text-slate-700 group-hover:text-indigo-600" />
          </button>
          <button
            onClick={handleResetZoom}
            className="p-4 bg-white/90 backdrop-blur-xl border border-slate-200 rounded-2xl hover:bg-indigo-50 transition-all shadow-xl hover:shadow-2xl group"
            title="Reset View"
          >
            <Maximize2 size={20} className="text-slate-700 group-hover:text-indigo-600" />
          </button>
          <div className="px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-black text-center">
            {zoomPercent}%
          </div>
        </div>

        {/* Strategic Legend - Moved to Bottom Left */}
        <div className="absolute bottom-10 left-10 z-30 bg-white/90 backdrop-blur-xl border border-slate-200 p-8 rounded-[2.5rem] shadow-2xl shadow-slate-200/50 w-64 space-y-6">
          <div className="flex items-center space-x-3 mb-2">
            <Layers size={16} className="text-indigo-600" />
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Strategic Legend</h4>
          </div>
          <div className="space-y-4">
            <div className="flex items-center text-[10px] font-black text-slate-900 uppercase tracking-widest">
              <span className="w-3 h-3 rounded-full bg-[#f43f5e] mr-4 shadow-lg shadow-rose-200"></span> Critical Load
            </div>
            <div className="flex items-center text-[10px] font-black text-slate-900 uppercase tracking-widest">
              <span className="w-3 h-3 rounded-full bg-[#f59e0b] mr-4 shadow-lg shadow-amber-200"></span> High Pressure
            </div>
            <div className="flex items-center text-[10px] font-black text-slate-900 uppercase tracking-widest">
              <span className="w-3 h-3 rounded-full bg-[#10b981] mr-4 shadow-lg shadow-emerald-200"></span> Capacity OK
            </div>
          </div>
        </div>
        <svg
          ref={svgRef}
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
          className={`w-full h-full p-10 drop-shadow-2xl ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}


          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <defs>
            {/* Shadow filter */}
            <filter id="softShadow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceAlpha" stdDeviation="1.5" />
              <feOffset dx="0" dy="2" result="offsetblur" />
              <feComponentTransfer><feFuncA type="linear" slope="0.1" /></feComponentTransfer>
              <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>

            {/* Map background gradient */}
            <linearGradient id="mapGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: '#f8fafc', stopOpacity: 1 }} />
              <stop offset="50%" style={{ stopColor: '#f1f5f9', stopOpacity: 1 }} />
              <stop offset="100%" style={{ stopColor: '#e2e8f0', stopOpacity: 1 }} />
            </linearGradient>

            {/* Border gradient */}
            <linearGradient id="borderGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: '#6366f1', stopOpacity: 0.6 }} />
              <stop offset="50%" style={{ stopColor: '#8b5cf6', stopOpacity: 0.4 }} />
              <stop offset="100%" style={{ stopColor: '#6366f1', stopOpacity: 0.6 }} />
            </linearGradient>

            {/* Pattern for map texture */}
            <pattern id="mapPattern" x="0" y="0" width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.3" fill="#cbd5e1" opacity="0.3" />
            </pattern>
          </defs>

          <g>
            {/* Render based on map level */}
            {mapLevel === 'district' && selectedDistrict && DISTRICT_CONNECTIONS[selectedDistrict]?.map(([from, to], i) => {
              const start = getCityPos(from);
              const end = getCityPos(to);

              // Skip if coordinates are missing (0,0)
              if ((start.x === 0 && start.y === 0) || (end.x === 0 && end.y === 0)) return null;

              return (
                <line
                  key={i}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#E2E8F0"
                  strokeWidth={2 * invZoom}
                  strokeDasharray={`${4 * invZoom}, ${4 * invZoom}`}
                />
              );
            })}

            {mapLevel === 'state' ? (
              // State Level - Show GeoJSON with D3
              maharashtraGeoJSON.features.map((feature: any, index: number) => {
                const districtName = feature.properties.district;
                const path = pathGenerator(feature);

                // Match with mock data
                const districtData = DISTRICTS.find(d => d.name.toLowerCase() === districtName?.toLowerCase());
                const color = districtData ? getStatusColor(districtData.risk) : '#e2e8f0'; // Default gray if no data
                const isHovered = hoveredItem === (districtData?.id || districtName);

                if (!path) return null;

                return (
                  <path
                    key={index}
                    d={path}
                    fill={isHovered ? '#4f46e5' : color} // Highlights on hover
                    stroke="white"
                    strokeWidth={isHovered ? 2 : 1}
                    className="transition-colors duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredItem(districtData?.id || districtName)}
                    onMouseLeave={() => setHoveredItem(null)}
                    onClick={() => {
                      if (districtData) handleDistrictClick(districtData.id);
                    }}
                  />
                );
              })
            ) : (
              // District Level - Show Cities
              CITIES
                .filter(city => city.districtId === selectedDistrict)
                .map((city) => {
                  const pos = getCityPos(city.id);
                  const color = getStatusColor(city.risk);
                  const isHovered = hoveredItem === city.id;

                  const outerRadius = (isHovered ? 25 : 20) * invZoom;
                  const innerRadius = (isHovered ? 15 : 12) * invZoom;
                  const fontSize = (isHovered ? 10 : 8) * invZoom;
                  const textOffset = (isHovered ? 35 : 28) * invZoom;

                  return (
                    <g
                      key={city.id}
                      className="cursor-pointer group"
                      onMouseEnter={() => setHoveredItem(city.id)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => onSelectCity(city.id)}
                    >
                      <circle cx={pos.x} cy={pos.y} r={outerRadius} fill="white" filter="url(#softShadow)" className="transition-all duration-300" />
                      <circle cx={pos.x} cy={pos.y} r={innerRadius} fill={color} className="transition-all duration-300" />
                      <text
                        x={pos.x}
                        y={pos.y + textOffset}
                        textAnchor="middle"
                        fontSize={fontSize}
                        fontWeight="900"
                        className={`uppercase tracking-[0.1em] transition-all duration-300 ${isHovered ? 'fill-indigo-600' : 'fill-slate-500'}`}
                        style={{ pointerEvents: 'none' }}
                      >
                        {city.name}
                      </text>
                    </g>
                  );
                })
            )}
          </g>
        </svg>

        {/* Tooltip */}
        {hoveredItem && (() => {
          // Find data whether it's a district ID or city ID
          const data = mapLevel === 'state'
            ? DISTRICTS.find(d => d.id === hoveredItem || d.name === hoveredItem)
            : CITIES.find(c => c.id === hoveredItem);

          if (!data) return null;

          // Simple centered or top-right positioning for tooltip is often safer than tracking mouse exactly for complex SVG
          // But we can try to follow mouse if we had mouse pos state. 
          // For now, let's keep it fixed or simple since we don't have mouse coordinates in state anymore other than drag.
          // A fixed position top-left or top-right is a good fallback.

          return (
            <div
              className="absolute z-50 bg-[#0B0F19] border border-white/5 rounded-[2rem] shadow-2xl w-72 animate-in fade-in zoom-in-95 pointer-events-auto"
              style={{
                top: '20px',
                left: '20px',
              }}
            >
              <div className="p-7 space-y-5">
                <h5 className="font-black text-lg tracking-tight text-white uppercase italic">{data.name}</h5>

                <div className="space-y-4">
                  <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-[0.2em]">
                    <span className="text-slate-400">Active Cases</span>
                    <span className="text-white text-sm">{data.totalCases}</span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-[0.2em]">
                    <span className="text-slate-400">Risk Vector</span>
                    <span className={`${data.risk === 'High' ? 'text-[#f43f5e]' :
                      data.risk === 'Moderate' ? 'text-[#f59e0b]' :
                        'text-[#10b981]'
                      } text-sm font-black`}>
                      {data.risk.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="pt-5 border-t border-white/10">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (mapLevel === 'state') {
                        const district = DISTRICTS.find(d => d.id === hoveredItem || d.name === hoveredItem);
                        if (district) handleDistrictClick(district.id);
                      } else {
                        onSelectCity(hoveredItem);
                      }
                    }}
                    className="w-full flex items-center justify-between text-indigo-400 hover:text-indigo-300 transition-colors group/link"
                  >
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                      {mapLevel === 'state' ? 'View District' : 'Access Command Link'}
                    </span>
                    <ArrowRight size={14} className="group-hover/link:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Status Bar */}
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center space-x-8 px-10 py-4 bg-white/90 backdrop-blur-2xl border border-slate-200 rounded-full shadow-2xl shadow-slate-200/50 hidden md:flex">
          <div className="flex items-center space-x-3">
            <Globe size={16} className="text-indigo-600" />
            <span className="text-[10px] font-black text-slate-900 uppercase tracking-[0.3em]">
              {mapLevel === 'state' ? 'Maharashtra State View' : 'District Mesh Synchronized'}
            </span>
          </div>
          <div className="w-px h-4 bg-slate-200"></div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Sector OK</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></div>
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Alerts Active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapPage;
