import type { ViewportBox, ViewportPoint } from 'triiiceratops';

interface Column {
  left: number;
  right: number;
  height: number;
  centers: number[];
  slope: number | number[];
}

interface Scan {
  width: number;
  height: number;
  columns: Column[];
}

const scans: Record<string, Scan> = {
  'GA 2523 190r': {
    width: 600,
    height: 900,
    columns: [
      {
        left: 51,
        right: 474,
        height: 23,
        slope: -0.016,
        centers: [
          107, 131, 154, 178, 202, 227, 251, 275, 300, 324, 349, 372, 395, 420, 444, 468, 492, 515,
          540, 565, 589, 613, 638, 662, 687, 712, 736, 762
        ]
      }
    ]
  },
  'GA 2523 195v': {
    width: 600,
    height: 900,
    columns: [
      {
        left: 142,
        right: 564,
        height: 23,
        slope: 0.014,
        centers: [
          105, 129, 153, 179, 204, 228, 253, 277, 302, 326, 350, 375, 399, 423, 447, 471, 495, 519,
          544, 567, 592, 617, 642, 665, 691, 715, 740, 765
        ]
      }
    ]
  },
  'GA L60 64r': {
    width: 1024,
    height: 1444,
    columns: [
      {
        left: 36,
        right: 854,
        height: 37,
        slope: [
          0, 0.017, 0.03, 0.028, 0.03, 0.033, 0.024, 0.026, 0.03, 0.026, 0.026, 0.028, 0.033, 0.035,
          0.038, 0.031, 0.028, 0.031, 0.021, 0.005
        ],
        centers: [
          80, 120, 152, 189, 226, 262, 304, 350, 389, 428, 465, 504, 545, 583, 620, 662, 706, 751,
          800, 852, 896, 936, 975, 1018, 1058, 1099, 1138, 1177, 1212
        ]
      }
    ]
  },
  'GA L587 p. 66': {
    width: 600,
    height: 900,
    columns: [
      {
        left: 150,
        right: 354,
        height: 22,
        slope: 0.026,
        centers: [
          189, 213, 237, 260, 283, 307, 328, 349, 373, 395, 418, 443, 467, 490, 512, 536, 558, 582,
          605, 627, 650, 672, 695, 718
        ]
      },
      {
        left: 379,
        right: 578,
        height: 22,
        slope: 0.018,
        centers: [
          195, 218, 241, 263, 286, 309, 332, 355, 378, 402, 424, 447, 470, 492, 515, 538, 561, 584,
          607, 629, 652, 676, 698, 720
        ]
      }
    ]
  },
  'GA L2010 40v': {
    width: 600,
    height: 900,
    columns: [
      {
        left: 230,
        right: 592,
        height: 22,
        slope: 0,
        centers: [
          161, 183, 206, 228, 251, 274, 296, 318, 341, 364, 386, 408, 430, 453, 477, 500, 523, 545,
          568, 590, 614, 637, 660, 683, 706, 729
        ]
      }
    ]
  },
  'GA 1 72v': {
    width: 600,
    height: 967,
    columns: [
      {
        left: 146,
        right: 518,
        height: 18,
        slope: 0.006,
        centers: [
          125, 143, 161, 179, 197, 215, 233, 251, 269, 287, 306, 324, 341, 359, 377, 395, 413, 433,
          451, 468, 487, 505, 522, 541, 558, 577, 595, 613, 630, 649, 667, 685, 705, 725, 742, 761,
          778, 798
        ]
      }
    ]
  },
  'GA 1 73r': {
    width: 600,
    height: 967,
    columns: [
      {
        left: 67,
        right: 429,
        height: 18,
        slope: [
          -0.043, -0.043, -0.04, -0.04, -0.04, -0.04, -0.04, -0.038, -0.038, -0.038, -0.035, -0.033,
          -0.03, -0.027, -0.025, -0.022, -0.02, -0.018, -0.018, -0.015, -0.015, -0.015, -0.014,
          -0.014, -0.012, -0.012, -0.012, -0.012, -0.01, -0.01, -0.01, -0.01, -0.006
        ],
        centers: [
          135, 154, 173, 191, 209, 228, 246, 263, 283, 301, 320, 339, 357, 375, 394, 412, 430, 447,
          466, 485, 504, 521, 539, 557, 576, 593, 612, 629, 648, 667, 686, 705, 724, 743, 761, 779,
          798, 816
        ]
      }
    ]
  }
};

export interface LineRegion extends ViewportBox {
  rise: number;
  labelLeft: boolean;
}

export function lineRegions(key: string, page: ViewportBox): LineRegion[] {
  const scan = scans[key];
  if (!scan) return [];
  const sx = page.width / scan.width;
  const sy = page.height / scan.height;
  return scan.columns.flatMap(({ left, right, height, centers, slope }, col) =>
    centers.map((center, i) => ({
      x: page.x + left * sx,
      y: page.y + (center - height / 2) * sy,
      width: (right - left) * sx,
      height: height * sy,
      rise: (right - left) * sy * (typeof slope === 'number' ? slope : (slope[i] ?? 0)),
      labelLeft: scan.columns.length > 1 ? col === 0 : left > scan.width - right
    }))
  );
}

export function lineAt(regions: LineRegion[], point: ViewportPoint) {
  let closest = -1;
  let distance = Infinity;
  regions.forEach(({ x, y, width, height, rise }, i) => {
    const t = (point.x - x) / width;
    if (t < 0 || t > 1) return;
    const delta = Math.abs(point.y - y - height / 2 - (t - 0.5) * rise);
    if (delta < distance && delta <= height * 0.65) {
      distance = delta;
      closest = i;
    }
  });
  return closest;
}
