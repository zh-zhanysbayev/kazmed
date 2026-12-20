import { useSearchParams } from "react-router";
import { categories, products } from "../data/products";
import { ProductCard } from "../components/ProductCard";

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const query = params.get("q") ?? "";

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const needle = query.trim().toLowerCase();
  const filtered = products.filter(
    (p) =>
      (category === "" || p.categoryId === category) &&
      (needle === "" ||
        p.name.toLowerCase().includes(needle) ||
        p.description.toLowerCase().includes(needle)),
  );

  return (
    <>
      <h1>Каталог</h1>
      <div className="filters">
        <input
          type="search"
          placeholder="Поиск по названию"
          value={query}
          onChange={(e) => update("q", e.target.value)}
          aria-label="Поиск"
        />
        <select
          value={category}
          onChange={(e) => update("category", e.target.value)}
          aria-label="Категория"
        >
          <option value="">Все категории</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p>Ничего не найдено.</p>
      ) : (
        <div className="grid">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </>
  );
}
