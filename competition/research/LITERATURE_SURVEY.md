# FraudGraph AI — Literature Survey & Theoretical Foundation

*(All cited works correspond to published peer-reviewed papers, software library publications, and dataset whitepapers verified directly during Phase 10 preparation.)*

## 1. Foundational Literature Matrix

| Author(s) & Year | Title | Publication / Identifier | Core Relevance to FraudGraph AI |
|---|---|---|---|
| **Schölkopf, Platt, Shawe-Taylor, Smola & Williamson (2001)** | *Estimating the Support of a High-Dimensional Distribution* | *Neural Computation*, 13(7):1443–1471 · DOI `10.1162/089976601750264965` | Mathematical formulation of `OneClassSVM`: mapping normal data via RBF kernels and separating origin with margin controlled by `nu` (`sklearn.svm.OneClassSVM`). |
| **Liu, Ting & Zhou (2008)** | *Isolation Forest* | *IEEE ICDM 2008*, pp. 413–422 · DOI `10.1109/ICDM.2008.17` | Tree-based isolation benchmark (`sklearn.ensemble.IsolationForest`), evaluated side-by-side against OCSVM on identical chronological splits (`ROC-AUC 0.79453`, `AP 0.00294`). |
| **Breunig, Kriegel, Ng & Sander (2000)** | *LOF: Identifying Density-Based Local Outliers* | *ACM SIGMOD 2000*, pp. 93–104 · DOI `10.1145/342009.335388` | Local density novelty detector (`LocalOutlierFactor(novelty=True)`) benchmarked against global SVM hypersurfaces (`ROC-AUC 0.75429`, `16.3%` recall at 1% val FPR threshold). |
| **Altman, Blanuša, von Niederhäusern, Egressy, Anghel & Atasu (2023)** | *Realistic Synthetic Financial Transactions for Anti-Money Laundering Models* | *NeurIPS 2023 Datasets & Benchmarks* · DOI `10.48550/arXiv.2306.16424` | Authoritative IBM AML simulation (`HI-Small_Trans.csv`: `5,078,345` txs, `515,088` accounts, `9` typologies), documenting money-laundering subgraph structures vs. real-world generalization caveats. |
| **Lundberg & Lee (2017)** | *A Unified Approach to Interpreting Model Predictions* | *NeurIPS 2017*, pp. 4765–4774 · DOI `10.48550/arXiv.1705.07874` | Shapley additive attribution foundation; informs FraudGraph AI's empirical `KernelExplainer` feasibility profiling (`850.54 ms/tx` on Tier 3 with `K=25`) and strict gating behind on-demand execution. |
| **Weber, Domeniconi, Chen, Weidele, Bellei, Robinson & Leiserson (2019)** | *Anti-Money Laundering in Bitcoin: Experimenting with Graph Convolutional Networks for Financial Forensics* | *KDD '19 Workshop on Anomaly Detection in Finance* · `arXiv:1908.02591` | Motivates integrating structural transaction-graph centrality and community context over raw payment metadata while enforcing temporal causality. |
| **Pedregosa et al. (2011)** | *Scikit-learn: Machine Learning in Python* | *JMLR* 12:2825–2830 | Prescribed Python ML framework (`scikit-learn==1.10.0`, `Pipeline`, `RobustScaler`, `OneHotEncoder`, `OneClassSVM`). |
| **Hagberg, Schult & Swart (2008)** | *Exploring Network Structure, Dynamics, and Function using NetworkX* | *SciPy 2008*, pp. 11–15 | Authoritative Python graph engine (`networkx==3.7`) powering directed multi-edge storage, Louvain communities, PageRank, and causal ego-network traversal. |

## 2. Research Gaps Addressed by FraudGraph AI

1. **Non-Monotonic Ordering & Random-Split Leakage in Academic Demos:** Many AML tutorials split transactions randomly or compute degree/velocity globally, leaking future laundering bursts into history. FraudGraph AI enforces positional parsing + deterministic `(tx_timestamp, source_row_index)` sorting before `60% / 20% / 20%` splits and strict `< t` causal computation.
2. **Account ID Collisions & Multi-Currency Mixing:** Canonical `BankCode:AccountNumber` identifiers and train-only USD FX conversion eliminate cross-bank collisions and currency distortion across 15 dataset currencies.
3. **Black-Box Score Opacity & LLM Hallucination Risk:** Rather than asking an LLM to invent explanations or treating OCSVM decision margins as probabilities, FraudGraph AI keeps `calibrated_probability = null` and separates statistical deviation, perturbation/KernelSHAP sensitivity, and causal 1-hop graph evidence.
