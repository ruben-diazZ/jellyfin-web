type LazyCallback = (entry: IntersectionObserverEntry, observer: IntersectionObserver) => void;

interface LazyLoaderOptions {
    callback: LazyCallback;
}

export class LazyLoader {
    options: LazyLoaderOptions | null;
    observer: IntersectionObserver | null = null;

    constructor(options: LazyLoaderOptions) {
        this.options = options;
    }

    createObserver() {
        const callback = this.options!.callback;

        const newObserver = new IntersectionObserver(
            (entries, observer) => {
                entries.forEach(entry => {
                    callback(entry, observer);
                });
            },
            {
                rootMargin: '50%',
                threshold: 0
            });

        this.observer = newObserver;
    }

    addElements(elements: HTMLCollectionOf<Element> | Element[]) {
        let observer = this.observer;

        if (!observer) {
            this.createObserver();
            observer = this.observer;
        }

        Array.from(elements).forEach((element) => {
            observer!.observe(element);
        });
    }

    destroyObserver() {
        const observer = this.observer;

        if (observer) {
            observer.disconnect();
            this.observer = null;
        }
    }

    destroy() {
        this.destroyObserver();
        this.options = null;
    }
}

function unveilElements(elements: HTMLCollectionOf<Element> | Element[], callback: LazyCallback) {
    if (!elements.length) {
        return;
    }
    const lazyLoader = new LazyLoader({
        callback: callback
    });
    lazyLoader.addElements(elements);
}

export function lazyChildren(elem: Element, callback: LazyCallback) {
    unveilElements(elem.getElementsByClassName('lazy'), callback);
}

export default {
    LazyLoader: LazyLoader,
    lazyChildren: lazyChildren
};
