import React, { useState, useRef, useEffect } from 'react';
import { Building2, DoorOpen, ChevronDown, Check } from 'lucide-react';

const FLOORS = Array.from({ length: 10 }, (_, idx) => idx + 4); // Pisos 4 al 13

function getRoomsForFloor(floor) {
  const rooms = [];
  for (let i = 1; i <= 10; i++) {
    const num = String(i).padStart(2, '0');
    rooms.push(`${floor}${num}A`);
    rooms.push(`${floor}${num}B`);
  }
  return rooms; // 20 habitaciones por piso
}

export default function RoomSelector({ value = '', onChange }) {
  const [selectedFloor, setSelectedFloor] = useState(() => {
    if (!value) return '';
    const match = String(value).match(/^(\d{1,2})\d{2}[AB]$/);
    return match ? Number(match[1]) : '';
  });

  const [openMenu, setOpenMenu] = useState(null); // 'floor' | 'room' | null
  const containerRef = useRef(null);

  useEffect(() => {
    if (!value) {
      setSelectedFloor('');
      return;
    }
    const match = String(value).match(/^(\d{1,2})\d{2}[AB]$/);
    if (match) setSelectedFloor(Number(match[1]));
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const rooms = selectedFloor ? getRoomsForFloor(selectedFloor) : [];

  const handleSelectFloor = (floor) => {
    setSelectedFloor(floor);
    onChange(''); // Limpia habitación previa al cambiar de piso
    setOpenMenu('room'); // Abre automáticamente las habitaciones de ese piso
  };

  const handleSelectRoom = (room) => {
    onChange(room);
    setOpenMenu(null);
  };

  return (
    <div ref={containerRef} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {/* Paso 1: Selector de Piso */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'floor' ? null : 'floor')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-sm transition-all ${
            openMenu === 'floor'
              ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white'
              : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className={`truncate ${selectedFloor ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
              {selectedFloor ? `Piso ${selectedFloor}` : '1. Elegir piso (4–13)'}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              openMenu === 'floor' ? 'rotate-180 text-indigo-600' : ''
            }`}
          />
        </button>

        {openMenu === 'floor' && (
          <div className="absolute z-40 mt-2 w-full min-w-[240px] bg-white rounded-2xl shadow-xl border border-slate-200 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
              Selecciona el piso
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {FLOORS.map((floor) => {
                const active = selectedFloor === floor;
                return (
                  <button
                    key={floor}
                    type="button"
                    onClick={() => handleSelectFloor(floor)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    <span>Piso {floor}</span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Paso 2: Selector de Habitación */}
      <div className="relative">
        <button
          type="button"
          disabled={!selectedFloor}
          onClick={() => setOpenMenu(openMenu === 'room' ? null : 'room')}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-sm transition-all ${
            !selectedFloor
              ? 'border-slate-200 bg-slate-100/80 text-slate-400 cursor-not-allowed'
              : openMenu === 'room'
              ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white'
              : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <DoorOpen className={`w-4 h-4 shrink-0 ${selectedFloor ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className={`truncate ${value ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
              {value ? `Hab. ${value}` : selectedFloor ? '2. Elegir habitación' : 'Primero elige piso'}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              openMenu === 'room' ? 'rotate-180 text-indigo-600' : ''
            }`}
          />
        </button>

        {openMenu === 'room' && selectedFloor && (
          <div className="absolute right-0 z-40 mt-2 w-full min-w-[270px] sm:min-w-[300px] bg-white rounded-2xl shadow-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between mb-2 px-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Habitaciones — Piso {selectedFloor}
              </p>
              <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                20 hab.
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
              {rooms.map((room) => {
                const active = value === room;
                return (
                  <button
                    key={room}
                    type="button"
                    onClick={() => handleSelectRoom(room)}
                    className={`py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                    }`}
                  >
                    {room}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
