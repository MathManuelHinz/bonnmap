

let graph;

function preload() {
  graph = loadJSON("bonn_graph_normalized.json");  // local file or URL
}

let nodeList = [];
let edgeList = [];

// Color schemes: each has close (d=0) and far (d=1) colors as [r, g, b]
const COLOR_SCHEMES = {
  tealCoral: {
    close: [13, 148, 136],   // Teal
    far: [249, 115, 22],     // Coral 
  },
  classic: {
    close: [255, 100, 50],   // Red/Orange
    far: [100, 50, 200],     // Blue/Purple
  },
  greenPurple: {
    close: [34, 197, 94],    // Green 
    far: [168, 85, 247],     // Purple
  },
  redBlue: {
    close: [239, 68, 68],   // Red
    far: [59, 130, 246],      // Blue
  },
};


let currentColorScheme = "greenPurple";

let use_boundary = false;

// Convex hull using Graham scan algorithm
function convexHull(points) {
  if (points.length < 3) return points;
  

  let start = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].y > points[start].y || 
        (points[i].y === points[start].y && points[i].x < points[start].x)) {
      start = i;
    }
  }
  

  [points[0], points[start]] = [points[start], points[0]];
  const pivot = points[0];
  

  const sorted = points.slice(1).sort((a, b) => {
    const angleA = Math.atan2(a.y - pivot.y, a.x - pivot.x);
    const angleB = Math.atan2(b.y - pivot.y, b.x - pivot.x);
    return angleA - angleB;
  });
  
  const hull = [pivot];
  for (const p of sorted) {
    while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) {
      hull.pop();
    }
    hull.push(p);
  }
  return hull;
}

function cross(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function getColor(d) {
  const scheme = COLOR_SCHEMES[currentColorScheme];
  return [
    map(d, 0, 1, scheme.close[0], scheme.far[0]),
    map(d, 0, 1, scheme.close[1], scheme.far[1]),
    map(d, 0, 1, scheme.close[2], scheme.far[2]),
  ];
}

function setup() {
  createCanvas(1000, 1000);
  //noLoop(); 
  nodeList = graph.nodes;
  edgeList = graph.edges;


  let xs = nodeList.map(n => n.x);
  let ys = nodeList.map(n => n.y);
  let minX = Math.min(...xs), maxX = Math.max(...xs);
  let minY = Math.min(...ys), maxY = Math.max(...ys);

  for (let n of nodeList) {
    n._sx = map(n.x, minX, maxX, 50, width - 50);
    n._sy = map(n.y, minY, maxY, height - 50, 50);
  }
}

function draw() {
  background(255);

  for (let e of edgeList) {
    let a = nodeList[e.u];
    let b = nodeList[e.v];
    if (!a || !b) continue;
    

    let avgD = (a.min_distance_normalized + b.min_distance_normalized) / 2;
    

    let avgSize = map(avgD, 0, 1, 16, 2);
    let edgeWeight = avgSize * 0.4;  
    
    let [r, g, b_col] = getColor(avgD);
    
    stroke(r, g, b_col, 180);
    strokeWeight(edgeWeight);
    line(a._sx, a._sy, b._sx, b._sy);
  }

  noStroke();
  for (let n of nodeList) {
    let d = n.min_distance_normalized;
    
    let size = map(d, 0, 1, 14, 4);
    
    let [r, g, b] = getColor(d);
    
    fill(r, g, b);
    circle(n._sx, n._sy, size);
  }
  
  // Draw boundary around outer vertices
  if (use_boundary) {
    const points = nodeList.map(n => ({ x: n._sx, y: n._sy }));
    const hull = convexHull([...points]);
    
    const [r_b, g_b, b_b] = COLOR_SCHEMES[currentColorScheme].far;
    stroke(r_b, g_b, b_b);
    strokeWeight(2);
    noFill();
    beginShape();
    for (const p of hull) {
      vertex(p.x, p.y);
    }
    endShape(CLOSE);
  }
}

function keyPressed() {
  if (key === 's' || key === 'S') {
    saveTransparent();
  }
}

function saveTransparent() {
  // Clear to transparent fill(0) for profile picture
  clear();

  for (let e of edgeList) {
    let a = nodeList[e.u];
    let b = nodeList[e.v];
    if (!a || !b) continue;
    
    let avgD = (a.min_distance_normalized + b.min_distance_normalized) / 2;
    let avgSize = map(avgD, 0, 1, 16, 2);
    let edgeWeight = avgSize * 0.4;
    
    let [r_col, g_col, b_col] = getColor(avgD);
    
    stroke(r_col, g_col, b_col, 180);
    strokeWeight(edgeWeight);
    line(a._sx, a._sy, b._sx, b._sy);
  }

  noStroke();
  for (let n of nodeList) {
    let d = n.min_distance_normalized;
    let size = map(d, 0, 1, 14, 4);
    let [r, g, b] = getColor(d);
    
    fill(r, g, b);
    circle(n._sx, n._sy, size);
  }
  
  if (use_boundary) {
    const points = nodeList.map(n => ({ x: n._sx, y: n._sy }));
    const hull = convexHull([...points]);
    
    const [r_b, g_b, b_b] = COLOR_SCHEMES[currentColorScheme].close;
    stroke(r_b, g_b, b_b);
    strokeWeight(2);
    noFill();
    beginShape();
    for (const p of hull) {
      vertex(p.x, p.y);
    }
    endShape(CLOSE);
  }
  
  saveCanvas('bonn_map', 'png');
  
  redraw();
}


