import { BuiltInDeviceCategory, DeviceCategory } from '../../types';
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

const HUAWEI_ICON_MAP: Record<BuiltInDeviceCategory, string> = {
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

export function getDeviceSvgDataUri(category: DeviceCategory, customIcon?: string): string {
  if (customIcon) return customIcon;
  if (category in HUAWEI_ICON_MAP) {
    return HUAWEI_ICON_MAP[category as BuiltInDeviceCategory];
  }
  return genericIcon;
}

const dataUriCache = new Map<string, string>();

async function fetchUrlAsDataUri(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const cached = dataUriCache.get(url);
  if (cached) return cached;
  const res = await fetch(url);
  if (!res.ok) return url;
  const blob = await res.blob();
  const dataUri = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(url);
    reader.readAsDataURL(blob);
  });
  dataUriCache.set(url, dataUri);
  return dataUri;
}

/** 导出 PNG / SVG 前将外挂图标的相对 URL 内联为 Data URI，防止离线打开或 Canvas 绘制丢图 */
export async function inlineSvgExternalImages(svgEl: SVGSVGElement): Promise<void> {
  const images = Array.from(svgEl.querySelectorAll('image'));
  await Promise.all(
    images.map(async (img) => {
      const href =
        img.getAttribute('xlink:href') ||
        img.getAttribute('href') ||
        img.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!href || href.startsWith('data:')) return;
      const inlined = await fetchUrlAsDataUri(href);
      img.setAttribute('href', inlined);
      img.setAttribute('xlink:href', inlined);
    })
  );
}
