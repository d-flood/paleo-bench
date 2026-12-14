import type { Sample } from './bench';

interface ImageInfo {
  id: string;
  type: string;
  profile: string;
  width: number;
  height: number;
  sizes: { width: number; height: number }[];
}

const manifestId = 'urn:paleo-bench:v2';
export const canvasId = (sample: Sample) => manifestId + ':canvas:' + sample.id;

async function imageInfo(url: string): Promise<ImageInfo> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Image information returned ${r.status}`);
  return r.json();
}

function canvas(sample: Sample, info: ImageInfo) {
  const id = canvasId(sample);
  const { width, height } = info;
  const service = sample.image.replace(/\/info\.json$/, '');
  const resolved = info.id.replace(/\/$/, '');
  const thumb = info.sizes.find((s) => s.width >= 160) ?? info.sizes.at(-1)!;
  return {
    id,
    type: 'Canvas',
    label: { none: [sample.ms + ', ' + sample.folio] },
    width,
    height,
    thumbnail: [
      {
        id: `${resolved}/0,0,${width},${height}/${thumb.width},${thumb.height}/0/default.jpg`,
        type: 'Image',
        format: 'image/jpeg',
        ...thumb
      }
    ],
    items: [
      {
        id: id + ':page',
        type: 'AnnotationPage',
        items: [
          {
            id: id + ':image',
            type: 'Annotation',
            motivation: 'painting',
            target: id,
            body: {
              id: resolved + '/full/max/0/default.jpg',
              type: 'Image',
              format: 'image/jpeg',
              width,
              height,
              service: [{ id: service, type: info.type, profile: info.profile }]
            }
          }
        ]
      }
    ]
  };
}

export async function folioManifest(samples: Sample[]) {
  // The microfilm canvases share a scan and its short-lived IIIF image URL.
  const images = new Map<string, Promise<ImageInfo>>();
  const items = await Promise.all(
    samples.map(async (sample) => {
      if (!images.has(sample.image)) images.set(sample.image, imageInfo(sample.image));
      return canvas(sample, await images.get(sample.image)!);
    })
  );
  return {
    '@context': 'http://iiif.io/api/presentation/3/context.json',
    id: manifestId,
    type: 'Manifest',
    label: { en: ['Paleo Bench · Byzantine Greek'] },
    items
  };
}
