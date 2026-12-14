import React, { useEffect, useState } from 'react';
import { Button, message, Modal, Table, Tag } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { apiFetchAuditLogs, AuditLogEntry } from '../../api/onlineApi';

interface AuditLogModalProps {
  open: boolean;
  projectId?: string;
  projectName?: string;
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({
  open,
  projectId,
  projectName,
  onClose,
}) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiFetchAuditLogs(projectId);
      setLogs(list);
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open, projectId]);

  return (
    <Modal
      title={
        <div className="flex items-center justify-between pr-8">
          <span>
            操作日志记录
            {projectName ? ` — ${projectName}` : '（全部在线记录）'}
          </span>
          <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        </div>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={780}
    >
      <Table
        size="small"
        loading={loading}
        rowKey="id"
        dataSource={logs}
        pagination={{ pageSize: 15, size: 'small' }}
        scroll={{ y: 380 }}
        columns={[
          {
            title: '时间',
            dataIndex: 'timestamp',
            width: 165,
            render: (ts) => new Date(ts).toLocaleString(),
          },
          {
            title: '操作人',
            dataIndex: 'username',
            width: 110,
            render: (u) => <Tag color="blue" className="m-0">{u}</Tag>,
          },
          {
            title: '动作',
            dataIndex: 'action',
            width: 115,
            render: (a: string) => {
              const color = a.includes('删除')
                ? 'red'
                : a.includes('创建') || a.includes('同步')
                ? 'green'
                : a.includes('权限')
                ? 'gold'
                : 'cyan';
              return <Tag color={color} className="m-0">{a}</Tag>;
            },
          },
          ...(!projectId
            ? [{ title: '对象/项目', dataIndex: 'projectName', width: 170, ellipsis: true }]
            : []),
          {
            title: '变更详情',
            dataIndex: 'detail',
            ellipsis: true,
          },
        ]}
      />
    </Modal>
  );
};
