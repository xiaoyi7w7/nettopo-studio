import { DeviceCategory } from '../../types';
import coreSwitchIcon from '../../assets/huawei-icons/core_switch.png?inline';
import switchIcon from '../../assets/huawei-icons/switch.png?inline';
import firewallIcon from '../../assets/huawei-icons/firewall.png?inline';
import lbIcon from '../../assets/huawei-icons/lb.png?inline';
import routerIcon from '../../assets/huawei-icons/router.png?inline';
import serverIcon from '../../assets/huawei-icons/server.png?inline';
import ztnaIcon from '../../assets/huawei-icons/ztna.png?inline';
import ispCloudIcon from '../../assets/huawei-icons/isp_cloud.png?inline';
import ipsIcon from '../../assets/huawei-icons/ips.png?inline';
import slbIcon from '../../assets/huawei-icons/slb.png?inline';
import antiddosIcon from '../../assets/huawei-icons/antiddos.png?inline';
import sslOffloadIcon from '../../assets/huawei-icons/ssl_offload.png?inline';
import wafIcon from '../../assets/huawei-icons/waf.png?inline';
import apIcon from '../../assets/huawei-icons/ap.png?inline';
import acIcon from '../../assets/huawei-icons/ac.png?inline';
import acgIcon from '../../assets/huawei-icons/acg.png?inline';
import securityIcon from '../../assets/huawei-icons/security.png?inline';
import genericIcon from '../../assets/huawei-icons/generic.png?inline';

const HUAWEI_ICON_MAP: Record<DeviceCategory, string> = {
  core_switch: coreSwitchIcon,
  switch: switchIcon,
  firewall: firewallIcon,
  lb: lbIcon,
  router: routerIcon,
  server: serverIcon,
  ztna: ztnaIcon,
  isp_cloud: ispCloudIcon,
  ips: ipsIcon,
  slb: slbIcon,
  antiddos: antiddosIcon,
  ssl_offload: sslOffloadIcon,
  waf: wafIcon,
  ap: apIcon,
  ac: acIcon,
  acg: acgIcon,
  security: securityIcon,
  generic: genericIcon,
};

export function getDeviceSvgDataUri(category: DeviceCategory): string {
  return HUAWEI_ICON_MAP[category] ?? genericIcon;
}
