import osmnx as ox
import networkx as nx
import json
import numpy as np
from shapely.geometry import Point
from shapely.ops import unary_union


ADDRESSES = [
    "Poppelsdorfer Allee 45, 53115 Bonn, Germany",
    "Endenicher Allee 60, 53115 Bonn, Germany",
    "Lennéstraße 2, 53113 Bonn, Germany",
    "Vivatsgasse 7, 53111 Bonn, Germany"
]


RADIUS = 1500 



address_coords = []
for addr in ADDRESSES:
    location = ox.geocode(addr)
    address_coords.append(location)
    print(f"  {addr}: {location}")



G = ox.graph_from_place("Bonn, Germany", network_type="drive")

# Remove autobahn 
edges_to_remove = []
for u, v, key, data in G.edges(keys=True, data=True):
    highway = data.get("highway", "")
    if isinstance(highway, list):
        if any(h in ["motorway", "motorway_link"] for h in highway):
            edges_to_remove.append((u, v, key))
    elif highway in ["motorway", "motorway_link"]:
        edges_to_remove.append((u, v, key))

G.remove_edges_from(edges_to_remove)
print(f"  Removed {len(edges_to_remove)} autobahn edges")

G = ox.project_graph(G)


nodes_gdf, edges_gdf = ox.convert.graph_to_gdfs(G, nodes=True, edges=True)


from pyproj import Transformer
transformer = Transformer.from_crs("EPSG:4326", nodes_gdf.crs, always_xy=True)
address_points_projected = []
for lat, lon in address_coords:
    x, y = transformer.transform(lon, lat)
    address_points_projected.append(Point(x, y))


circles = [pt.buffer(RADIUS) for pt in address_points_projected]
blob = unary_union(circles)


nodes_in_blob = nodes_gdf[nodes_gdf.geometry.within(blob)].index.tolist()
print(f"  Found {len(nodes_in_blob)} nodes within blob")


H = G.subgraph(nodes_in_blob).copy()


if nx.is_weakly_connected(H):
    pass 
else:
    largest_cc = max(nx.weakly_connected_components(H), key=len)
    H = H.subgraph(largest_cc).copy()


filtered_nodes, filtered_edges = ox.convert.graph_to_gdfs(
    H, nodes=True, edges=True, node_geometry=True, fill_edge_geometry=True
)


node_min_distances = {}
for node_id, row in filtered_nodes.iterrows():
    node_point = row.geometry
    distances = []
    for addr_point in address_points_projected:
        dist = node_point.distance(addr_point)
        distances.append(dist)
    node_min_distances[node_id] = {
        "min_distance": min(distances),
        "distances": distances,
    }


xs = filtered_nodes["x"].to_numpy()
ys = filtered_nodes["y"].to_numpy()

min_x, max_x = xs.min(), xs.max()
min_y, max_y = ys.min(), ys.max()

norm_x = (xs - min_x) / (max_x - min_x)
norm_y = (ys - min_y) / (max_y - min_y)

all_min_dists = [node_min_distances[nid]["min_distance"] for nid in filtered_nodes.index]
max_dist = max(all_min_dists) if all_min_dists else 1

node_ids = filtered_nodes.index.to_list()
id_to_idx = {nid: i for i, nid in enumerate(node_ids)}

export_nodes = [
    {
        "id": int(nid),
        "x": float(nx_val),
        "y": float(ny_val),
        "min_distance": float(node_min_distances[nid]["min_distance"]),
        "min_distance_normalized": float(node_min_distances[nid]["min_distance"] / max_dist),
        "distances_to_addresses": [float(d) for d in node_min_distances[nid]["distances"]],
    }
    for nid, nx_val, ny_val in zip(node_ids, norm_x, norm_y)
]

export_edges = [
    {
        "u": int(id_to_idx[u]),
        "v": int(id_to_idx[v]),
    }
    for u, v, _data in H.edges(data=True)
    if u in id_to_idx and v in id_to_idx
]

graph_json = {
    "nodes": export_nodes,
    "edges": export_edges,
    "addresses": [
        {"name": addr, "lat": lat, "lon": lon}
        for addr, (lat, lon) in zip(ADDRESSES, address_coords)
    ],
}

print(f"Exporting {len(export_nodes)} nodes and {len(export_edges)} edges...")
with open("bonn_graph_normalized.json", "w") as f:
    json.dump(graph_json, f)

print("Done!")