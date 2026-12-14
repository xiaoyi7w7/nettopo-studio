import React, { useState } from 'react';
import { Alert, Button, Input } from 'antd';
import { LockOutlined, LoginOutlined } from '@ant-design/icons';
import { sha256Hex } from '../../utils/sha256';

const PASSCODE_HASH = 'c10c30e711f6c7970af4ba823dcaec3b16cd3ec5d8bed8babcaf162936394958';
const AUTH_STORAGE_KEY = 'nettopo_auth_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function isAuthenticatedSession(): boolean {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { hash: string; expiresAt: number };
    return parsed.hash === PASSCODE_HASH && parsed.expiresAt > Date.now();
  } catch {
    return false;
  }
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

interface LoginGateProps {
  onSuccess: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({ onSuccess }) => {
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = () => {
    if (!password.trim()) {
      setErrorMsg('请输入访问密码');
      return;
    }
    const digest = sha256Hex(password.trim());
    if (digest === PASSCODE_HASH) {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          hash: PASSCODE_HASH,
          expiresAt: Date.now() + SESSION_TTL_MS,
        })
      );
      setErrorMsg('');
      onSuccess();
    } else {
      setErrorMsg('密码错误，请重试');
    }
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-4">
      <div className="w-full max-w-sm bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/20 p-7 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-lg shadow-blue-500/30">
            NT
          </div>
          <div className="text-lg font-bold text-slate-800">NetTopo Studio</div>
          <div className="text-xs text-slate-500">
            网络工程设计、拓扑绘制与布线表工作台
          </div>
        </div>

        <div className="space-y-3">
          <Input.Password
            size="large"
            autoFocus
            prefix={<LockOutlined className="text-slate-400" />}
            placeholder="请输入访问密码"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            onPressEnter={handleSubmit}
          />

          {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

          <Button
            type="primary"
            size="large"
            block
            icon={<LoginOutlined />}
            onClick={handleSubmit}
          >
            登录进入工作台
          </Button>
        </div>
      </div>
    </div>
  );
};
