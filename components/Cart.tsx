import { Pic } from "./Wall";

export const INSTAGRAM = "https://www.instagram.com/lokicoffee.pk/";

export function Cart() {
  return (
    <section data-cart-scene aria-labelledby="cart-title" className="z-1 absolute inset-0 text-cream opacity-0">
      <Pic part="cart" pic="street/{v}-calm" className="absolute inset-0 h-full w-full object-cover" />
      <div data-cart className="absolute">
        <Pic part="cart" pic="sets/cart-ground" data-cart-ground="" className="absolute inset-0 h-full w-full" />
        <Pic part="cart" pic="sets/cart-off" data-cart-off="" className="absolute inset-0 h-full w-full" />
        <Pic part="cart" pic="sets/cart-on" data-cart-on="" alt="The LO-KI coffee cart with its lights on" className="absolute inset-0 h-full w-full" />
        <canvas data-cart-line className="absolute inset-0 h-full w-full" aria-hidden="true" />
        <Pic part="cart" pic="key/plate" data-plate="cart" className="plate absolute" />
      </div>
      <div data-cart-text data-go="cart" className="cart-text absolute opacity-0">
        <h2 id="cart-title" className="title">Bring the Loki experience to your event</h2>
        <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="cta mt-5 md:mt-8">
          Message on Instagram<span className="sr-only"> (opens @lokicoffee.pk in a new tab)</span>
        </a>
      </div>
    </section>
  );
}
