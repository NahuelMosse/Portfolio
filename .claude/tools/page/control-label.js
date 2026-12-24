(el) => `${el.tagName.toLowerCase()}${el.name ? `[name=${el.name}]` : el.id ? `#${el.id}` : ''}${el.tagName === 'INPUT' && el.type !== 'text' ? `[type=${el.type}]` : ''}`
