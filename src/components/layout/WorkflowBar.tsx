import React from 'react';
import { useUIStore, WorkflowStepKey } from '../../store/useUIStore';

const STEPS: { key: WorkflowStepKey; num: number; label: string }[] = [
  { key: 'hardware', num: 1, label: '硬件清单' },
  { key: 'devices', num: 2, label: '设备清单' },
  { key: 'floorplan', num: 3, label: '机房平面图' },
  { key: 'rack', num: 4, label: '设备上架图' },
  { key: 'topology', num: 5, label: '网络拓扑' },
  { key: 'vlan', num: 6, label: 'VLAN规划' },
  { key: 'ip', num: 7, label: 'IP地址规划' },
  { key: 'links', num: 8, label: '设备连线表' },
  { key: 'login', num: 9, label: '设备登录信息' },
  { key: 'deliverables', num: 10, label: '标签/耗材与导出' },
];

export const WorkflowBar: React.FC = () => {
  const activeStep = useUIStore((s) => s.activeStep);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  return (
    <nav className="h-10 px-3 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0 select-none">
      {STEPS.map((step, idx) => {
        const active = activeStep === step.key;
        return (
          <React.Fragment key={step.key}>
            <button
              onClick={() => setActiveStep(step.key)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer border-0 transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold ${
                  active ? 'bg-white text-blue-600' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {step.num}
              </span>
              <span>{step.label}</span>
            </button>
            {idx < STEPS.length - 1 && (
              <span className="text-slate-300 text-xs px-0.5">›</span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
