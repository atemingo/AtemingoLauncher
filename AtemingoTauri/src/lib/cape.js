// Pelerin dokusunu ve geometrisini 3B önizlemelerde ortak ayarlar.
// skinview3d pelerini 1 birim kalınlığında bir kutu olarak çizer; yandan bakınca
// kutunun ince yan yüzleri ikinci bir şerit gibi görünür. Bu yüzden kutuyu
// sırt sırta iki düzleme indiriyoruz: tek kat, keskin doku, çift kenar yok.
export function styleCapeTexture(texture, three) {
  const { NearestFilter, NearestMipmapNearestFilter } = three;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 1;
  texture.needsUpdate = true;
}

export function flattenCape(viewer, { PlaneGeometry, Mesh, FrontSide }) {
  const capeGroup = viewer.playerObject?.skin?.cape;
  const box = capeGroup?.cape;
  if (!box || box.userData?.flattened) return;

  const material = box.material;
  if (material && FrontSide !== undefined) {
    material.side = FrontSide;
    material.needsUpdate = true;
  }
  const face = (uStart) => {
    const geometry = new PlaneGeometry(10, 16);
    const uv = geometry.attributes.uv;
    const u1 = uStart / 64;
    const u2 = (uStart + 10) / 64;
    const vTop = 1 - 1 / 32;
    const vBottom = 1 - 17 / 32;
    uv.setXY(0, u1, vTop);
    uv.setXY(1, u2, vTop);
    uv.setXY(2, u1, vBottom);
    uv.setXY(3, u2, vBottom);
    uv.needsUpdate = true;
    return geometry;
  };

  // İki düzlemi neredeyse sıfır aralıkla (0.01 birim) sırt sırta yerleştir;
  // yandan bakınca çift pelerin gibi ayrık görünmesin.
  const front = new Mesh(face(1), material);
  front.position.set(0, -8, 0.505);
  const back = new Mesh(face(12), material);
  back.position.set(0, -8, 0.495);
  back.rotation.y = Math.PI;

  box.userData.flattened = true;
  box.visible = false;
  capeGroup.add(front, back);
}
