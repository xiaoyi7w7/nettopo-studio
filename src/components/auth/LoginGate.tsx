import React, { useState } from 'react';
import { Alert, Button, Input, message, Tabs } from 'antd';
import { LockOutlined, LoginOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons';
import { useAuthStore } from '../../store/useAuthStore';

export const LoginGate: React.FC = () => {
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!username.trim()) {
      setErrorMsg('请输入用户名');
      return;
    }
    if (!password) {
      setErrorMsg('请输入密码');
      return;
    }
    if (mode === 'register') {
      if (password.length < 4) {
        setErrorMsg('密码长度至少 4 位');
        return;
      }
      if (password !== confirmPwd) {
        setErrorMsg('两次输入的密码不一致');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const u = await login(username, password);
        message.success(`欢迎回来，${u.username}`);
      } else {
        const u = await register(username, password);
        message.success(`注册成功！${u.username}（当前仅拥有本地项目权限，如需编辑在线项目请联系管理员授权）`);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-4">
      <div className="w-full max-w-sm bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/20 p-7 space-y-4">
        <div className="flex flex-col items-center text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-lg shadow-blue-500/30">
            NT
          </div>
          <div className="text-lg font-bold text-slate-800">NetTopo Studio</div>
          <div className="text-xs text-slate-500">
            网络工程设计、拓扑绘制与布线表工作台
          </div>
        </div>

        <Tabs
          centered
          size="small"
          activeKey={mode}
          onChange={(k) => {
            setMode(k as 'login' | 'register');
            setErrorMsg('');
          }}
          items={[
            { key: 'login', label: '账号登录' },
            { key: 'register', label: '注册新账号' },
          ]}
        />

        <div className="space-y-3">
          <Input
            size="large"
            autoFocus
            prefix={<UserOutlined className="text-slate-400" />}
            placeholder="用户名"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            onPressEnter={handleSubmit}
          />

          <Input.Password
            size="large"
            prefix={<LockOutlined className="text-slate-400" />}
            placeholder="密码"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            onPressEnter={handleSubmit}
          />

          {mode === 'register' && (
            <Input.Password
              size="large"
              prefix={<LockOutlined className="text-slate-400" />}
              placeholder="确认密码"
              value={confirmPwd}
              onChange={(e) => {
                setConfirmPwd(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              onPressEnter={handleSubmit}
            />
          )}

          {mode === 'register' && (
            <div className="text-[11px] text-slate-400 leading-relaxed">
              注：新注册账号默认仅可新建和修改本地项目，修改在线项目需管理员授权。
            </div>
          )}

          {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

          <Button
            type="primary"
            size="large"
            block
            loading={loading}
            icon={mode === 'login' ? <LoginOutlined /> : <UserAddOutlined />}
            onClick={handleSubmit}
          >
            {mode === 'login' ? '登录进入工作台' : '注册并进入'}
          </Button>
        </div>
      </div>
    </div>
  );
};
