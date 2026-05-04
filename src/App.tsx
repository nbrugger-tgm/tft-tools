import { createEffect, createMemo, createSignal, For, JSX, onMount, type Component } from 'solid-js';

import stash from './stash.json';

function sell8modTemplate(data: { layouts: Map<string, number>, divPrice: number, regexPrice: number, basePrice: number }) {
  const buyAllPrice = Math.floor(data.basePrice + (data.regexPrice - data.basePrice) / 2);
  return `WTS Softcore
--------{**Layouts**}--------
${Array.from(data.layouts.entries()).map(([name, count]) => ` -***${name}*** (stock: x${count})`).join('\n')}

---------{**Prices**}---------
*No Regex*:   ${data.basePrice} :chaos: each (${Math.round(data.divPrice / data.basePrice)} maps per :divine:)
*WithRegex*: ${data.regexPrice} :chaos: each (${Math.round(data.divPrice / data.regexPrice)} maps per :divine:) (**Regex CAN be with quant**)

Regex per DM, for random ign \`@NitonFx WTB 8 mods\``
}

type StashItems = Record<"items", typeof stash.items>;


const App: Component = ()=>{
  return <div>
    <StashLoader />
  </div>
}

const StashLoader: Component = () => {
  const bulkThreshold = createStore("bulkThreshold", 60);
  const stashData = createStore("stashData",{ items: [] } as StashItems);
  const divPrice = createStore("divPrice", 215);
  const regexPrice = createStore("regexPrice",13);
  const basePrice = createStore("basePrice",10);

  const layouts = createMemo(() => {
    const layoutMap = new Map<string, number>();
    for (const item of stashData.get().items) {
      if (item.baseType.includes(' Map') && item?.corrupted == true && ((item.explicitMods?.length ?? 0) >= 8 || item.identified == false)) {
        const name = item.baseType.substring(0, item.baseType.length - 4);
        const count = layoutMap.get(name) || 0;
        layoutMap.set(name, count + 1);
      }
    }
    return layoutMap;
  });

  const sellableLayouts = createMemo(() => {
    const result = new Map<string, number>();
    let random = 0;
    for (const [name, count] of layouts()) {
      if (count >= bulkThreshold.get()) {
        result.set(name, count);
      } else {
        random += count;
      }
    }
    if (random > 0) {
      result.set('Random', random);
    }
    return result;
  });

  function Input(props: {children: string, value: {get: () => number, set: (value: number) => void}}): JSX.Element {
    return <div class="flex flex-row gap-2 w-[15rem] justify-between">
          <label class="">{props.children}</label>
          <input class="border rounded w-[5rem]" type="number" value={props.value.get()} onInput={(e) => props.value.set(Number(e.currentTarget.value))} />
        </div>
  }

  function PriceCalculator(props: {layouts: Map<string, number>, divPrice: number, regexPrice: number, basePrice: number}): JSX.Element {
    const count = createSignalObject(0);
    const regex = createSignalObject(false);
    const price = ()=>regex.get() ? props.regexPrice : props.basePrice;
    const chaos = ()=>price() * count.get();
    const divines = ()=>Math.floor(chaos() / props.divPrice);
    const chaosLeft = ()=>chaos() % props.divPrice;
    return <div class="flex flex-col gap-1">
      <div>
        <input type='checkbox' id='useRegex' value={""+regex.get()} onInput={(e) => regex.set(e.currentTarget.checked)} />
        <label>Use Regex</label>
      </div>
      <Input value={count}>Maps</Input>
      <pre class="border rounded p-2 bg-gray-100 mt-3">
        {`I have ${count.get()} maps ${regex.get() ? 'matching your Regex' : ''}! Thats ${price()*count.get()}c or ${divines()} divs and ${chaosLeft()}c`}
      </pre>
    </div>;
  }
  function Valuation(props: {layouts: Map<string, number>, divPrice: number, basePrice: number, tab: number}): JSX.Element {
    
    function evaluate(layouts: Map<string, number>): number {
      let total = 0;
      for (const [name, count] of layouts) {
        if (name === 'Random') continue; // Skip random layouts
        total += count * props.basePrice;
      }
      return total;
    }
    const totalChaos = createMemo(() => evaluate(props.layouts));
    const snapshots = createStore("snapshots", [] as StashSnapshot[]);
    async function snapshot(){
      try {
        await downloadStash(props.tab);
      } catch (e) {
        window.alert("Failed to load stash: " + e);
        return;
      }
      snapshots.set([{ date: new Date().toISOString(), layouts: Array.from(sellableLayouts())}, ...snapshots.get()]);
    }
    return <div class="flex flex-col gap-1">
      <p>Current Value: {totalChaos()}c ({Math.floor(totalChaos() / props.divPrice)} divs + {totalChaos()%props.divPrice}c)</p>
      {snapshots.get().length > 0 ? <p>Diff to last: {totalChaos() - evaluate(new Map(snapshots.get()[0].layouts))}c</p> : null}
      {snapshots.get().length > 0 ? <p>Time since last: {Math.floor((new Date().getTime() - new Date(snapshots.get()[0].date).getTime()) / 1000 / 60 / 60)}h {Math.round((new Date().getTime() - new Date(snapshots.get()[0].date).getTime()) / 1000 / 60 % 60)}min</p> : null}
      <h2 class="underline text-center">Snapshots</h2>
      <div class='flex flex-col'>
        {snapshots.get().map((snapshot) => (
            <p class="border-l-3 border-green-700 pl-2">{new Date(snapshot.date).toLocaleTimeString()} =&gt {evaluate(new Map(snapshot.layouts))}c</p>
        ))}
      </div>
      <button class="bg-gray-300 border rounded" onClick={snapshot}>Take snapshot</button>
    </div>;
  }

  const tab = createStore("tab", 0);
  return (
      <div class="flex flex-col gap-2 p-3">
        <div class="flex flex-row gap-2 justify-start">
          <div class="flex flex-col gap-2">
            <h2 class="text-lg underline text-center">Pricing</h2>
            <Input value={bulkThreshold}>Minimum of maps with layout to sell separately</Input>  
            <Input value={divPrice}>Divine price (c)</Input>
            <Input value={regexPrice}>Regex price (c)</Input>
            <Input value={basePrice}>Base price (c)</Input>
          </div>
          <div class="border" />
          <div>
            <h2 class="text-lg underline text-center">Calculate Price</h2>
            <PriceCalculator
              layouts={sellableLayouts()}
              divPrice={divPrice.get()}
              regexPrice={regexPrice.get()}
              basePrice={basePrice.get()} />
          </div>
          <div class="border" />
          <div>
            <h2 class="text-lg underline text-center">Stash tab loading</h2>
            <Input value={tab}>Stash tab</Input>
            <button class="bg-gray-300 p-1 border rounded" onClick={() => downloadStash(tab.get()).then(data => stashData.set(data)).catch(()=>window.alert("Fail to load stash"))}>Load API Stash tab</button>
          </div>
          <div class="border" />
          <div>
            <h2 class="text-lg underline text-center">Valuation</h2>
            <Valuation
              layouts={sellableLayouts()}
              divPrice={divPrice.get()}
              basePrice={basePrice.get()}
              tab={tab.get()} />
          </div>
        </div>
        <pre class="border rounded p-2 bg-gray-100 mt-3">
          {sell8modTemplate({
            layouts: sellableLayouts(),
            divPrice: divPrice.get(),
            regexPrice: regexPrice.get(),
            basePrice: basePrice.get()
          })}
        </pre>
      </div>
  );
};
type StashSnapshot = {
  date: string
  layouts: [string, number][],
}
function createStore<T>(name: string, initialValue: T) {
  const [get, set] = createSignal(initialValue);


  onMount(() =>  {
    const storedValue = localStorage.getItem(name);
    if(storedValue)
      set(JSON.parse(storedValue));
  });

  createEffect(() => {
    localStorage.setItem(name, JSON.stringify(get()));
  });

  return { get, set } as const;
}
type SignalObject<T> = {
  get: () => T;
  set: (value: T) => void;
};
function createSignalObject<T>(value: T):SignalObject<T> {
  const [get, set] = createSignal(value);
  return { get, set } as const;
}
async function downloadStash(tab: number): Promise<StashItems> {
  "use server";
  throw Error("Add POESESSID code :)");
  const response = await fetch(`https://www.pathofexile.com/character-window/get-stash-items?accountName={accountName}&realm=pc&league={league}&tabs=1&tabIndex=${tab}`, {
    headers: {
      "Cookie": "POESESSID={POESESSID}"
    }
  });
  return await response.json();
}

export default App;
