import React, { useState } from 'react';
import { Alert, Button, Input, Space, Switch, Table, Tag } from 'antd';
import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';
import { DEVICE_CATEGORY_META } from '../../core/defaults';

export const LoginInfoView: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const updateDevice = useProjectStore((s) => s.updateDevice);
  const updateDeviceLogin = useProjectStore((s) => s.updateDeviceLogin);
  const setActiveStep = useUIStore((s) => s.setActiveStep);

  const [showPlaintext, setShowPlaintext] = useState(false);

  if (!currentProject) return null;
  const ownDevices = currentProject.devices.filter((d) => !d.isExternal);
  const logins = currentProject.deviceLogins ?? {};

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-hidden">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm text-slate-800">9、设备登录信息</span>
          <Tag color="blue" className="m-0">共 {ownDevices.length} 台本方设备</Tag>
          <span className="flex items-center gap-1.5 text-slate-500">
            {showPlaintext ? <EyeOutlined /> : <EyeInvisibleOutlined />}
            明文显示密码
            <Switch size="small" checked={showPlaintext} onChange={setShowPlaintext} />
          </span>
        </div>
        <Space>
          <Button size="small" onClick={() => setActiveStep('deliverables')}>
            下一步：标签/耗材与全套导出 →
          </Button>
        </Space>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3">
        <Alert
          type="warning"
          showIcon
          message="所有登录凭据仅保存在您本机浏览器 IndexedDB 中，不会上传任何服务器；导出全套 Excel 时可选择是否脱敏。"
        />

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={ownDevices}
            columns={[
              {
                title: '序号',
                width: 56,
                align: 'center',
                render: (_, __, idx) => idx + 1,
              },
              { title: '设备名称', dataIndex: 'name', width: 250, ellipsis: true },
              {
                title: '设备类型',
                width: 120,
                render: (_, rec) => DEVICE_CATEGORY_META[rec.category]?.label ?? rec.category,
              },
              {
                title: '带内/带外管理地址',
                width: 160,
                render: (_, rec) => (
                  <Input
                    size="small"
                    placeholder="如 172.23.206.1"
                    value={rec.asset?.mgmtIp ?? ''}
                    onChange={(e) =>
                      updateDevice(rec.id, { asset: { ...rec.asset, mgmtIp: e.target.value } })
                    }
                  />
                ),
              },
              {
                title: 'Console 口密码',
                width: 180,
                render: (_, rec) => {
                  const val = logins[rec.id]?.consolePassword ?? '';
                  return showPlaintext ? (
                    <Input
                      size="small"
                      value={val}
                      onChange={(e) =>
                        updateDeviceLogin(rec.id, { consolePassword: e.target.value })
                      }
                    />
                  ) : (
                    <Input.Password
                      size="small"
                      value={val}
                      onChange={(e) =>
                        updateDeviceLogin(rec.id, { consolePassword: e.target.value })
                      }
                    />
                  );
                },
              },
              {
                title: '账号与密码',
                render: (_, rec) => {
                  const val = logins[rec.id]?.accountInfo ?? '';
                  return showPlaintext ? (
                    <Input
                      size="small"
                      placeholder="如 admin / Admin@123"
                      value={val}
                      onChange={(e) =>
                        updateDeviceLogin(rec.id, { accountInfo: e.target.value })
                      }
                    />
                  ) : (
                    <Input.Password
                      size="small"
                      placeholder="如 admin / Admin@123"
                      value={val}
                      onChange={(e) =>
                        updateDeviceLogin(rec.id, { accountInfo: e.target.value })
                      }
                    />
                  );
                },
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
