import { Link } from "react-router";
import { categories, products } from "../data/products";
import { ProductCard } from "../components/ProductCard";

export function Home() {
  return (
    <>
      <section className="hero">
        <h1>Медицинские товары и оборудование для Казахстана</h1>
        <p>От шприцов и тонометров до КТ и МРТ — всё для клиник и частной практики.</p>
        <Link to="/catalog" className="btn">
          Перейти в каталог
        </Link>
      </section>

      <section>
        <h2>Категории</h2>
        <div className="grid">
          {categories.map((c) => (
            <Link key={c.id} to={`/catalog?category=${c.id}`} className="tile">
              <h3>{c.name}</h3>
              <p>{c.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2>Популярные товары</h2>
        <div className="grid">
          {products.slice(0, 4).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </>
  );
}
