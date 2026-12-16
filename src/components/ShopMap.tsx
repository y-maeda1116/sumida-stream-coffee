import type { Component } from "solid-js";
import { onSettled, onCleanup, createEffect } from "solid-js";
import L from "leaflet";
import type { Shop, StationName } from "../types/shop";
import { buildPopupHtml } from "../utils/popup";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
// 影は 41x41 の原画しかなく、高解像度画面で拡大されるため 2 倍に引き伸ばした画像を使う（表示サイズは変わらない）
import markerShadow from "../assets/marker-shadow-2x.png";
import styles from "./ShopMap.module.css";

const CENTER: [number, number] = [35.7005, 139.792];
const DEFAULT_ZOOM = 14;

// Vite がアイコンのファイル名にハッシュを付けるため、Leaflet の自動判定が外れて 404 になる。パスを明示する
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  shadowSize: [41, 41],
});

interface ShopMapProps {
  shops: Shop[];
  selectedStation: StationName | null;
  onShopSelect: (id: string) => void;
}

export const ShopMap: Component<ShopMapProps> = (props) => {
  let mapContainer!: HTMLDivElement;
  let map: L.Map;
  let markers: L.LayerGroup;

  onSettled(() => {
    map = L.map(mapContainer);

    markers = L.layerGroup().addTo(map);
    // 先に表示範囲を決めてからタイルを足す。逆だと中心・ズーム 14 のタイルを取ったあとにズームが変わり、読み込みが無駄になる
    renderMarkers(props.shops);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      detectRetina: true, // 高解像度ディスプレイでは 1 つ上のズームのタイルを取得して鮮明にする
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
  });

  onCleanup(() => {
    if (map) map.remove();
  });

  const renderMarkers = (shops: Shop[]) => {
    if (!markers) return;
    markers.clearLayers();

    shops.forEach((shop) => {
      const marker = L.marker([shop.lat, shop.lng]).bindPopup(buildPopupHtml(shop));

      marker.on("click", () => {
        props.onShopSelect(shop.id);
      });

      markers.addLayer(marker);
    });

    if (shops.length > 0) {
      const bounds = L.latLngBounds(shops.map((s) => [s.lat, s.lng]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: DEFAULT_ZOOM });
    } else {
      map.setView(CENTER, DEFAULT_ZOOM);
    }
  };

  // 最初の effect が onSettled より先に走ることがあるため、地図の準備後にも描く
  createEffect(() => props.shops, renderMarkers);

  return <div ref={mapContainer} class={styles.mapContainer} />;
};
