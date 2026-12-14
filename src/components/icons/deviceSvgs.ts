import { DeviceCategory } from '../../types';
import coreSwitchIcon from '../../assets/huawei-icons/core_switch.png?inline';
import switchIcon from '../../assets/huawei-icons/switch.png?inline';
import firewallIcon from '../../assets/huawei-icons/firewall.png?inline';
import lbIcon from '../../assets/huawei-icons/lb.png?inline';
import routerIcon from '../../assets/huawei-icons/router.png?inline';
import serverIcon from '../../assets/huawei-icons/server.png?inline';
import securityIcon from '../../assets/huawei-icons/security.png?inline';
import ispCloudIcon from '../../assets/huawei-icons/isp_cloud.png?inline';
import genericIcon from '../../assets/huawei-icons/generic.png?inline';

const HUAWEI_ICON_MAP: Record<DeviceCategory, string> = {
  core_switch: coreSwitchIcon,
  switch: switchIcon,
  firewall: firewallIcon,
  lb: lbIcon,
  router: routerIcon,
  server: serverIcon,
  security: securityIcon,
  isp_cloud: ispCloudIcon,
  generic: genericIcon,
};

export function getDeviceSvgDataUri(category: DeviceCategory): string {
  return HUAWEI_ICON_MAP[category] ?? genericIcon;
}
