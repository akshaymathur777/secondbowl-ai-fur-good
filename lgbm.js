/* Minimal LightGBM multiclass walker for the exported dump_model JSON. */
(function (global) {
  function walk(node, row) {
    while (node.leaf_value === undefined) {
      const value = row[node.split_feature];
      const missing = value === null || value === undefined || Number.isNaN(value);
      let goLeft;
      if (missing) {
        goLeft = !!node.default_left;
      } else if ((node.decision_type || "<=") === "<=") {
        goLeft = value <= node.threshold;
      } else {
        goLeft = value === node.threshold;
      }
      node = goLeft ? node.left_child : node.right_child;
    }
    return node.leaf_value;
  }

  function softmax(raw) {
    const max = Math.max(...raw);
    const exps = raw.map((v) => Math.exp(v - max));
    const sum = exps.reduce((a, b) => a + b, 0);
    return exps.map((v) => v / sum);
  }

  function predictProba(dump, features) {
    const nClass = 5;
    const raw = [0, 0, 0, 0, 0];
    dump.tree_info.forEach((tree, i) => {
      raw[i % nClass] += walk(tree.tree_structure, features);
    });
    return softmax(raw);
  }

  global.SecondBowlLGBM = { predictProba };
})(window);
