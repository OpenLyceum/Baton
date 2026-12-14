// Adapted from SceneryStack chipper/wrappers/a11y-view (MIT, see LICENSE).

  ( () => {
    // Number of alerts that remain in the Activity log
    const ACTIVITY_LOG_LENGTH = 40;

    // Helpers to keep shouldDisplay predicates readable when filtering ARIA attributes.
    const DISPLAY_WHEN_TRUE = value => value === 'true';
    const DISPLAY_WHEN_NOT_FALSE = value => value !== 'false';
    const DISPLAY_WHEN_PRESENT = value => value && value.trim().length > 0;
    const RELATIONSHIP_PLACEHOLDER = '...';
    let RELATIONSHIP_LOOKUP_ROOT = null;

    /**
     * Formats IDREF-based relationship attributes by showing readable content for simple elements. If the referenced
     * element is a heading or paragraph, return its text as-is; otherwise fall back to the standard placeholder.
     * Missing references are called out so broken relationships are visible in the viewer.
     *
     * @param {string} value
     * @param {HTMLElement} element
     * @returns {string}
     */
    function formatRelationshipValue( value, element ) {

      // Prefer the live PDOM root when available so we can resolve IDs even after sanitization in the development view.
      const doc = RELATIONSHIP_LOOKUP_ROOT || ( element ? element.ownerDocument : document );

      return value.split( /\s+/ ).map( idref => {
        if ( !idref ) {
          return RELATIONSHIP_PLACEHOLDER;
        }

        const target = doc.getElementById( idref );
        if ( !target ) {
          return 'Missing!';
        }

        const tag = target.tagName.toLowerCase();
        if ( tag === 'p' || /^h[1-6]$/.test( tag ) ) {
          const text = target.textContent || '';
          const tagLabel = `(${tag}) `;
          return text ? `${tagLabel}${text}` : `${tagLabel}${idref} (empty)`;
        }

        return RELATIONSHIP_PLACEHOLDER;
      } ).join( ' ' );
    }

    /**
     * Formats the value for an ARIA attribute using optional value formatting metadata.
     *
     * @param {{ name: string, shouldDisplay?: function(string, HTMLElement): boolean, formatValue?: function(string, HTMLElement): string }} config
     * @param {string} value
     * @param {HTMLElement} element
     * @returns {string}
     */
    function formatAriaValue( config, value, element ) {
      if ( config.formatValue ) {
        return config.formatValue( value, element );
      }
      return value;
    }

    // The attributes that we want to display as additional data in the PDOM copy. Otherwise, these are invisible
    // unless you inspect the DOM. For each entry, you can provide a shouldDisplay predicate that will control
    // how it is shown.
    const IMPORTANT_ARIA_ATTRIBUTES = [
      // Roles and semantics
      { name: 'role' },
      { name: 'aria-roledescription', shouldDisplay: DISPLAY_WHEN_PRESENT },

      // Relationships and labelling
      { name: 'aria-label', shouldDisplay: DISPLAY_WHEN_PRESENT },
      { name: 'aria-labelledby', shouldDisplay: DISPLAY_WHEN_PRESENT, formatValue: formatRelationshipValue },
      { name: 'aria-describedby', shouldDisplay: DISPLAY_WHEN_PRESENT, formatValue: formatRelationshipValue },
      { name: 'aria-controls', shouldDisplay: DISPLAY_WHEN_PRESENT, formatValue: formatRelationshipValue },
      { name: 'aria-owns', shouldDisplay: DISPLAY_WHEN_PRESENT, formatValue: formatRelationshipValue },
      {
        name: 'aria-activedescendant',
        shouldDisplay: DISPLAY_WHEN_PRESENT,
        formatValue: formatRelationshipValue
      },

      // Visibility and modality
      { name: 'aria-hidden', shouldDisplay: DISPLAY_WHEN_TRUE },
      { name: 'aria-modal', shouldDisplay: DISPLAY_WHEN_TRUE },

      // Widget state
      { name: 'aria-expanded' },
      { name: 'aria-pressed' },
      { name: 'aria-checked' },
      { name: 'aria-selected', shouldDisplay: DISPLAY_WHEN_TRUE },
      { name: 'aria-current', shouldDisplay: DISPLAY_WHEN_NOT_FALSE },
      { name: 'aria-haspopup', shouldDisplay: DISPLAY_WHEN_NOT_FALSE },
      { name: 'aria-required', shouldDisplay: DISPLAY_WHEN_TRUE },
      { name: 'aria-invalid', shouldDisplay: DISPLAY_WHEN_NOT_FALSE },
      { name: 'aria-readonly', shouldDisplay: DISPLAY_WHEN_TRUE },
      { name: 'aria-disabled', shouldDisplay: DISPLAY_WHEN_TRUE },

      // Live region hints
      { name: 'aria-live', shouldDisplay: value => value && value !== 'off' },
      { name: 'aria-atomic', shouldDisplay: DISPLAY_WHEN_TRUE },

      // Orientation and range metadata
      { name: 'aria-orientation', shouldDisplay: DISPLAY_WHEN_PRESENT },
      { name: 'aria-valuemin' },
      { name: 'aria-valuemax' },
      { name: 'aria-valuetext' },

      // Set membership
      { name: 'aria-level', shouldDisplay: DISPLAY_WHEN_PRESENT },
      { name: 'aria-posinset', shouldDisplay: DISPLAY_WHEN_PRESENT },
      { name: 'aria-setsize', shouldDisplay: DISPLAY_WHEN_PRESENT },

      // Busy state
      { name: 'aria-busy', shouldDisplay: DISPLAY_WHEN_TRUE }
    ];

    const VIEW_MODES = {
      FORMATTED: 'formatted',
      DEVELOPMENT: 'development',
      LEGACY: 'legacy'
    };

    const VIEW_MODE_STORAGE_KEY = 'a11y-view-mode';
    const DEFAULT_VIEW_MODE = VIEW_MODES.FORMATTED;

    const queryParameters = new URLSearchParams( window.location.search );
    const SHOULD_PRINT_DEVELOPMENT_VIEW = queryParameters.has( 'printA11yView' );
    let hasPrintedDevelopmentView = false;

    const DEVELOPMENT_ALLOWED_ATTRIBUTES = new Set( [
      'role',
      'type',
      'name',
      'value',
      'checked',
      'disabled',
      'required',
      'hidden',
      'tabindex',
      'title',
      'alt',
      'lang',
      'for',
      'placeholder',
      'min',
      'max',
      'step'
    ] );

    const VOID_ELEMENTS = new Set( [
      'area',
      'base',
      'br',
      'col',
      'embed',
      'hr',
      'img',
      'input',
      'link',
      'meta',
      'param',
      'source',
      'track',
      'wbr'
    ] );

    const DEVELOPMENT_INDENT_SIZE_EM = 1.25;
    const INLINE_SINGLE_LINE_TAGS = new Set( [
      'a',
      'abbr',
      'button',
      'code',
      'em',
      'label',
      'small',
      'span',
      'strong'
    ] );
    const DEVELOPMENT_INLINE_TEXT_LIMIT = 80;
    const DEVELOPMENT_SOURCE_ID_SYMBOL = Symbol( 'a11yViewSourceNodeId' );
    let developmentSourceIdCounter = 0;
    let developmentLineLookup = new Map();
    let developmentFocusLines = [];
    const DEVELOPMENT_FOCUS_CLASS = 'development-focus-highlight';
    let currentFocusedElement = null;

    const domReferences = createDomReferences();
    const viewContainers = createViewContainers( domReferences.domCopyContainer );
    const viewRenderers = {
      [ VIEW_MODES.FORMATTED ]: renderFormattedView,
      [ VIEW_MODES.DEVELOPMENT ]: renderDevelopmentView,
      [ VIEW_MODES.LEGACY ]: renderLegacyView
    };

    const MUTATION_OBSERVER_CONFIG = {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true
    };

    // Maps the identified response category to its class name for CSS styling and abbreviated
    // badge contents for representation.
    const RESPONSE_TYPE_STYLES = {
      object: { className: 'alert-log-item--object', badge: 'OBJ' },
      context: { className: 'alert-log-item--context', badge: 'CTX' },
      help: { className: 'alert-log-item--help', badge: 'HLP' },
      other: { className: 'alert-log-item--other', badge: 'OTH' }
    };

    initializeViewModeControls( domReferences.viewModeControls, viewContainers );
    initializeActivityLogButton( domReferences.clearActivityLogButton, domReferences.alertList );
    connectSimulation( domReferences, viewContainers, viewRenderers, MUTATION_OBSERVER_CONFIG );

    /*******************************************************************************
     * Helper Functions
     */

    /**
     * Get all 'element' nodes off the parent element, placing them in an array for easy traversal.  Note that this
     * includes all elements, even those that are 'hidden' or purely for structure.
     *
     * @param  {HTMLElement} ancestor - parent whose children will be linearized
     * @returns {HTMLElement[]}
     */
    function getAllDOMElementsAsLinear( ancestor ) {

      // gets ALL descendant children for the element
      const children = ancestor.getElementsByTagName( '*' );

      const linearDOM = [];
      for ( let i = 0; i < children.length; i++ ) {

        // searching for the HTML element nodes (NOT Scenery nodes)
        if ( children[ i ].nodeType === Node.ELEMENT_NODE ) {
          linearDOM[ i ] = ( children[ i ] );
        }
      }
      return linearDOM;
    }

    /**
     * Apply the necessary styling to the PDOM copy so that it looks and behaves well. This includes removing from
     * navigation order and ensuring that all of the styling copied from the actual PDOM is removed so that the copy
     * is visible and elements have proper dimensions.
     *
     * @param {HTMLElement} root - ancestor element, this and all descendants will be styled
     */
    function styleCopy( root ) {
      const allElements = getAllDOMElementsAsLinear( root );

      for ( let i = 0; i < allElements.length; i++ ) {
        const element = allElements[ i ];

        // make sure nothing in copy is focusable
        element.tabIndex = '-1';

        // make sure that styling is removed, unless some styling was added just for the copy
        if ( element.className !== 'pdom-style' ) {
          element.removeAttribute( 'style' );
        }
      }
    }

    /**
     * Updates the data-active attribute for view containers so that only the selected view is marked active.
     *
     * @param {Object.<string, HTMLElement|null>} viewContainers
     * @param {string} viewMode
     */
    function setActiveView( viewContainers, viewMode ) {
      Object.keys( viewContainers ).forEach( key => {
        const container = viewContainers[ key ];
        if ( !container ) {
          return;
        }
        if ( key === viewMode ) {
          container.setAttribute( 'data-active', 'true' );
        }
        else {
          container.removeAttribute( 'data-active' );
        }
      } );
    }

    /**
     * Loads the persisted view mode preference from localStorage, falling back to the default on failure.
     *
     * @returns {string}
     */
    function loadViewMode() {
      try {
        const value = localStorage.getItem( VIEW_MODE_STORAGE_KEY );
        if ( value && Object.values( VIEW_MODES ).includes( value ) ) {
          return value;
        }
      }
      catch( e ) {
        // ignore storage errors, fall back to default
      }
      return DEFAULT_VIEW_MODE;
    }

    /**
     * Persists the current view mode selection to localStorage, intentionally ignoring storage failures.
     *
     * @param {string} viewMode
     */
    function storeViewMode( viewMode ) {
      try {
        localStorage.setItem( VIEW_MODE_STORAGE_KEY, viewMode );
      }
      catch( e ) {
        // ignore storage failures
      }
    }

    /**
     * Wires up the view mode radio group so that selections update the active DOM view and persisted preference.
     *
     * @param {HTMLElement|null} controls
     * @param {Object.<string, HTMLElement|null>} viewContainers
     * @returns {string} The mode that is active after initialization.
     */
    function initializeViewModeControls( controls, viewContainers ) {
      if ( !controls ) {
        return DEFAULT_VIEW_MODE;
      }

      const radioButtons = controls.querySelectorAll( 'input[name="a11y-view-mode"]' );
      let currentMode = loadViewMode();

      radioButtons.forEach( radio => {
        if ( radio.value === currentMode ) {
          radio.checked = true;
        }

        radio.addEventListener( 'change', event => {
          if ( event.target.checked ) {
            currentMode = event.target.value;
            storeViewMode( currentMode );
            setActiveView( viewContainers, currentMode );
          }
        } );
      } );

      if ( !Array.from( radioButtons ).some( radio => radio.checked ) ) {
        const firstRadio = Array.from( radioButtons )[ 0 ];
        if ( firstRadio ) {
          currentMode = firstRadio.value;
          firstRadio.checked = true;
        }
      }

      setActiveView( viewContainers, currentMode );
      return currentMode;
    }

    /**
     * Renders an unmodified copy of the PDOM into the legacy view container.
     *
     * @param {HTMLElement} pdomRoot
     * @param {HTMLElement|null} container
     */
    function renderLegacyView( pdomRoot, container ) {
      if ( !container ) {
        return;
      }
      container.innerHTML = '';
      const pdomCopy = pdomRoot.cloneNode( true );
      pdomCopy.removeAttribute( 'style' );
      container.appendChild( pdomCopy );
      addInlineAttributesTHTML( pdomCopy );
      styleCopy( pdomCopy );
    }

    // Elements that exist purely for document structure; we flatten them when building the formatted view.
    const DECORATOR_TAGS = new Set( [ 'SECTION', 'ARTICLE', 'MAIN', 'ASIDE' ] );

    let relatedGroupWrappers = null;

    /**
     * Renders a formatted, human-friendly representation of the PDOM structure.
     *
     * @param {HTMLElement} pdomRoot
     * @param {HTMLElement|null} container
     */
    function renderFormattedView( pdomRoot, container ) {
      if ( !container ) {
        return;
      }
      container.innerHTML = '';
      relatedGroupWrappers = new Map();
      try {
        const fragment = document.createDocumentFragment();
        appendFormattedContent( pdomRoot, fragment );

        if ( fragment.childNodes.length === 0 ) {
          const emptyMessage = document.createElement( 'p' );
          emptyMessage.textContent = 'No accessible content available.';
          fragment.appendChild( emptyMessage );
        }

        container.appendChild( fragment );
      }
      finally {
        relatedGroupWrappers = null;
      }
    }

    /**
     * Determines whether an element should be omitted from the formatted view.
     *
     * @param {HTMLElement} element
     * @returns {boolean}
     */
    function shouldSkipFormattedElement( element ) {
      if ( !element || element.nodeType !== Node.ELEMENT_NODE ) {
        return true;
      }
      if ( element.hidden || element.getAttribute( 'aria-hidden' ) === 'true' ) {
        return true;
      }
      const tagName = element.tagName;
      return tagName === 'SCRIPT' || tagName === 'STYLE' || tagName === 'TEMPLATE';
    }

    /**
     * Recursively walks the PDOM subtree and appends a lightly-processed clone into the formatted container.
     *
     * @param {HTMLElement|DocumentFragment} sourceParent - Node within the live PDOM that we are mirroring.
     * @param {HTMLElement|DocumentFragment} targetParent - Destination container in the formatted view.
     */
    function appendFormattedContent( sourceParent, targetParent ) {
      const nodes = Array.from( sourceParent.childNodes );
      let index = 0;

      while ( index < nodes.length ) {
        const node = nodes[ index ];

        if ( node.nodeType === Node.TEXT_NODE ) {
          appendFormattedTextNode( node, targetParent );
          index++;
          continue;
        }

        if ( node.nodeType !== Node.ELEMENT_NODE ) {
          index++;
          continue;
        }

        const element = node;
        if ( shouldSkipFormattedElement( element ) ) {
          index++;
          continue;
        }

        const headingLevel = getHeadingLevel( element );
        if ( headingLevel !== null ) {
          index = appendHeadingGroup( nodes, index, headingLevel, targetParent );
          continue;
        }

        appendFormattedNode( element, targetParent );
        index++;
      }
    }

    /**
     * Creates a grouped block starting with the heading at startIndex and including following siblings until another
     * heading of the same or higher level appears.
     *
     * @param {Node[]} nodes - Child nodes belonging to the current parent in the source PDOM.
     * @param {number} startIndex - Index of the heading that initiated this group.
     * @param {number} headingLevel - Numeric heading level (1-6) for the initiating heading.
     * @param {HTMLElement|DocumentFragment} targetParent - Destination container for the grouped content.
     * @returns {number} Index of the next node to process in the caller's loop.
     */
    /**
     * Builds the formatted output for a heading. The algorithm first tries to locate a sibling container whose ID
     * shares the heading's related group key and contains the "primary" token. When found, the heading and that
     * container are grouped together, mirroring the logical structure used in the PDOM. If no qualifying sibling is
     * present, we fall back to the legacy behavior of grouping contiguous content until the next heading of the same
     * or higher level.
     */
    function appendHeadingGroup( nodes, startIndex, headingLevel, targetParent ) {
      if ( headingLevel === 1 ) {
        // Top-level headings always stand alone; they do not own a grouped content block.
        const headingNode = nodes[ startIndex ];
        if ( headingNode && headingNode.nodeType === Node.ELEMENT_NODE && !shouldSkipFormattedElement( headingNode ) ) {
          appendFormattedNode( headingNode, targetParent );
        }
        return startIndex + 1;
      }

      const headingElement = nodes[ startIndex ];
      const headingGroupKey = headingElement && headingElement.nodeType === Node.ELEMENT_NODE ? getRelatedElementGroupKey( headingElement ) : null;
      const primaryIndex = findMatchingPrimarySiblingIndex( nodes, startIndex + 1, headingLevel, headingGroupKey );

      if ( primaryIndex !== null ) {
        const groupEndIndex = extendPrimaryGroupRange( nodes, primaryIndex, headingLevel, headingGroupKey );
        return appendHeadingGroupWithPrimary( nodes, startIndex, groupEndIndex, targetParent );
      }

      // Fall back to structural sections before reverting to the legacy heading range grouping.
      const sectionIndex = findFollowingSectionSiblingIndex( nodes, startIndex + 1, headingLevel );
      if ( sectionIndex !== null ) {
        return appendHeadingGroupWithPrimary( nodes, startIndex, sectionIndex, targetParent );
      }

      return appendDefaultHeadingGroup( nodes, startIndex, headingLevel, targetParent );
    }

    /**
     * Groups a heading with the sibling container that carries the "primary" descriptor and the same related group
     * key. Only nodes up to and including the matching container are copied to ensure the formatted view highlights the
     * intended logical section without over-nesting unrelated siblings.
     */
    function appendHeadingGroupWithPrimary( nodes, startIndex, groupEndIndex, targetParent ) {
      const groupContainer = document.createElement( 'div' );
      groupContainer.className = 'formatted-group';

      let index = startIndex;
      while ( index <= groupEndIndex ) {
        const current = nodes[ index ];

        if ( current.nodeType === Node.TEXT_NODE ) {
          appendFormattedTextNode( current, groupContainer );
          index++;
          continue;
        }

        if ( current.nodeType !== Node.ELEMENT_NODE ) {
          index++;
          continue;
        }

        const element = current;
        if ( shouldSkipFormattedElement( element ) ) {
          index++;
          continue;
        }

        appendFormattedNode( element, groupContainer );
        index++;
      }

      if ( groupContainer.childNodes.length > 0 ) {
        targetParent.appendChild( groupContainer );
      }

      return groupEndIndex + 1;
    }

    /**
     * Legacy fallback when no matching primary sibling exists. Continues to collect nodes until the next heading of the
     * same or higher level is encountered, preserving the previous structured output for PDOM fragments that have not
     * migrated to the new naming conventions yet.
     *
     * @param {Node[]} nodes
     * @param {number} startIndex
     * @param {number} headingLevel
     * @param {HTMLElement|DocumentFragment} targetParent
     * @returns {number} Index of the next node to process in the caller's loop.
     */
    function appendDefaultHeadingGroup( nodes, startIndex, headingLevel, targetParent ) {
      const groupContainer = document.createElement( 'div' );
      groupContainer.className = 'formatted-group';

      let index = startIndex;
      while ( index < nodes.length ) {
        const current = nodes[ index ];

        if ( current.nodeType === Node.TEXT_NODE ) {
          appendFormattedTextNode( current, groupContainer );
          index++;
          continue;
        }

        if ( current.nodeType !== Node.ELEMENT_NODE ) {
          index++;
          continue;
        }

        const element = current;
        if ( shouldSkipFormattedElement( element ) ) {
          index++;
          continue;
        }

        const currentHeadingLevel = getHeadingLevel( element );
        if ( index !== startIndex && currentHeadingLevel !== null && currentHeadingLevel <= headingLevel ) {
          break;
        }

        appendFormattedNode( element, groupContainer );
        index++;
      }

      if ( groupContainer.childNodes.length > 0 ) {
        targetParent.appendChild( groupContainer );
      }

      return index;
    }

    /**
     * Scans forward from a heading for the first sibling element that:
     *   - is not skipped by the formatted view filters,
     *   - does not introduce a new heading of the same or higher level, and
     *   - shares the heading's related group key while including the "primary" token in its ID.
     * Returning the index of this element lets the caller group only the heading and its authoritative content block.
     */
    function findMatchingPrimarySiblingIndex( nodes, startIndex, headingLevel, headingGroupKey ) {
      if ( headingGroupKey === null ) {
        return null;
      }

      for ( let index = startIndex; index < nodes.length; index++ ) {
        const current = nodes[ index ];

        if ( current.nodeType === Node.TEXT_NODE ) {
          continue;
        }

        if ( current.nodeType !== Node.ELEMENT_NODE ) {
          continue;
        }

        const element = current;
        if ( shouldSkipFormattedElement( element ) ) {
          continue;
        }

        const currentHeadingLevel = getHeadingLevel( element );
        if ( currentHeadingLevel !== null && currentHeadingLevel <= headingLevel ) {
          break;
        }

        const currentGroupKey = getRelatedElementGroupKey( element );
        if ( currentGroupKey === headingGroupKey && element.id && element.id.indexOf( 'primary' ) >= 0 ) {
          return index;
        }
      }

      return null;
    }

    /**
     * Looks for the first meaningful <section> sibling directly following the heading before another heading of the
     * same or higher level appears. Whitespace-only text nodes and skipped elements are ignored so that structural
     * sections adjacent to the heading can be grouped even if formatting inserts extra nodes.
     *
     * @param {Node[]} nodes
     * @param {number} startIndex
     * @param {number} headingLevel
     * @returns {number|null}
     */
    function findFollowingSectionSiblingIndex( nodes, startIndex, headingLevel ) {
      for ( let index = startIndex; index < nodes.length; index++ ) {
        const current = nodes[ index ];

        if ( current.nodeType === Node.TEXT_NODE ) {
          if ( current.textContent && current.textContent.trim().length > 0 ) {
            break;
          }
          continue;
        }

        if ( current.nodeType !== Node.ELEMENT_NODE ) {
          continue;
        }

        const element = current;
        if ( shouldSkipFormattedElement( element ) ) {
          continue;
        }

        const currentHeadingLevel = getHeadingLevel( element );
        if ( currentHeadingLevel !== null && currentHeadingLevel <= headingLevel ) {
          break;
        }

        const tagName = element.tagName.toLowerCase();
        if ( tagName === 'section' ) {
          return index;
        }

        // Keep scanning until we either encounter the next peer heading or exhaust the siblings.
        continue;
      }

      return null;
    }

    /**
     * Extends the primary group range to include additional siblings that share the same related group key, stopping
     * when the next heading (same or higher level) or an unrelated element is encountered.
     *
     * @param {Node[]} nodes
     * @param {number} primaryIndex
     * @param {number} headingLevel
     * @param {string|null} headingGroupKey
     * @returns {number}
     */
    function extendPrimaryGroupRange( nodes, primaryIndex, headingLevel, headingGroupKey ) {
      if ( headingGroupKey === null ) {
        return primaryIndex;
      }

      let lastIndex = primaryIndex;

      for ( let index = primaryIndex + 1; index < nodes.length; index++ ) {
        const current = nodes[ index ];

        if ( current.nodeType === Node.TEXT_NODE ) {
          lastIndex = index;
          continue;
        }

        if ( current.nodeType !== Node.ELEMENT_NODE ) {
          continue;
        }

        const element = current;
        if ( shouldSkipFormattedElement( element ) ) {
          continue;
        }

        const currentHeadingLevel = getHeadingLevel( element );
        if ( currentHeadingLevel !== null && currentHeadingLevel <= headingLevel ) {
          break;
        }

        const currentGroupKey = getRelatedElementGroupKey( element );
        if ( currentGroupKey !== headingGroupKey ) {
          break;
        }

        lastIndex = index;
      }

      return lastIndex;
    }

    /**
     * Clones a PDOM element into the formatted view, skipping decorator elements and removing unwanted styling.
     *
     * @param {HTMLElement} sourceElement - Element from the live PDOM.
     * @param {HTMLElement|DocumentFragment} targetParent - Container in the formatted view.
     */
    function appendFormattedNode( sourceElement, targetParent ) {
      if ( isDecoratorElement( sourceElement ) ) {
        appendFormattedContent( sourceElement, targetParent );
        return;
      }

      const clone = cloneFormattedElement( sourceElement );
      const groupKey = getRelatedElementGroupKey( sourceElement );
      if ( groupKey ) {
        clone.dataset.relatedGroupKey = groupKey;
      }
      targetParent.appendChild( clone );

      if ( groupKey ) {
        const groupInfo = ensureGroupWrapperForClone( clone, groupKey );
        if ( !groupInfo ) {
          attachCloneToExistingGroup( clone, groupKey );
        }
      }

      appendFormattedContent( sourceElement, clone );
      appendFormattedAriaDetails( sourceElement, clone, groupKey );
      finalizeFormattedElement( sourceElement, clone );
    }

    /**
     * Copies a text node into the formatted view, trimming and collapsing whitespace while preserving deliberate
     * leading/trailing spaces.
     *
     * @param {Text} textNode - Source text node from the PDOM.
     * @param {HTMLElement|DocumentFragment} targetParent - Destination container.
     */
    function appendFormattedTextNode( textNode, targetParent ) {
      if ( !textNode ) {
        return;
      }

      const content = textNode.textContent;
      if ( !content ) {
        return;
      }

      const collapsed = content.replace( /\s+/g, ' ' );
      const trimmed = collapsed.trim();
      if ( trimmed.length === 0 ) {
        return;
      }

      const needsLeadingSpace = /^\s/.test( content );
      const needsTrailingSpace = /\s$/.test( content );
      const finalText = `${needsLeadingSpace ? ' ' : ''}${trimmed}${needsTrailingSpace ? ' ' : ''}`;
      targetParent.appendChild( document.createTextNode( finalText ) );
    }

    /**
     * Creates a shallow clone for a source element, removing inline styling and neutralising focus management.
     *
     * @param {HTMLElement} sourceElement - Element from the live PDOM.
     * @returns {HTMLElement} Shallow clone ready to receive child content.
     */
    function cloneFormattedElement( sourceElement ) {
      const clone = sourceElement.cloneNode( false );
      clone.removeAttribute( 'style' );
      clone.tabIndex = -1;

      // Grouping names assigned in the simulation will not work when all cloned elements are in the same document.
      clone.removeAttribute( 'name' );
      return clone;
    }

    /**
     * Collects ARIA attributes that should be surfaced in the formatted view, respecting per-attribute filters.
     *
     * @param {HTMLElement} element
     * @returns {{ name: string, value: string }[]}
     */
    function collectImportantAriaAttributes( element ) {
      const attributes = [];

      IMPORTANT_ARIA_ATTRIBUTES.forEach( attributeDefinition => {
        const config = typeof attributeDefinition === 'string' ? { name: attributeDefinition } : attributeDefinition;
        const attributeName = config.name;
        const shouldDisplay = config.shouldDisplay;

        if ( element.hasAttribute( attributeName ) ) {
          const value = element.getAttribute( attributeName );

          if ( shouldDisplay && !shouldDisplay( value, element ) ) {
            return;
          }

          attributes.push( {
            name: attributeName,
            value: formatAriaValue( config, value, element )
          } );
        }
      } );

      return attributes;
    }

    /**
     * Appends ARIA attribute chips for the supplied element, either aggregating into a related group wrapper or
     * wrapping the individual clone when no grouping applies.
     *
     * @param {HTMLElement} sourceElement
     * @param {HTMLElement} clone
     * @param {string|null} groupKey
     */
    function appendFormattedAriaDetails( sourceElement, clone, groupKey ) {
      const attributes = collectImportantAriaAttributes( sourceElement );
      if ( attributes.length === 0 ) {
        return;
      }

      const resolvedGroupKey = groupKey || getRelatedElementGroupKey( sourceElement );

      if ( resolvedGroupKey ) {
        const groupInfo = ensureGroupWrapperForClone( clone, resolvedGroupKey );
        if ( !groupInfo ) {
          return;
        }
        const ariaBody = ensureGroupAriaContainer( groupInfo );
        if ( !ariaBody ) {
          return;
        }

        attributes.forEach( attribute => {
          const chip = document.createElement( 'span' );
          chip.className = 'aria-chip';
          chip.textContent = `${attribute.name}: ${attribute.value}`;
          ariaBody.appendChild( chip );
          groupInfo.attributeCount += 1;
        } );
        updateGroupWrapperDecoration( groupInfo );
        return;
      }

      const parent = clone.parentNode;
      if ( !parent ) {
        return;
      }

      const insertionPoint = clone.nextSibling;

      const wrapper = document.createElement( 'div' );
      wrapper.className = 'formatted-aria-block';

      const ariaContainer = document.createElement( 'div' );
      ariaContainer.className = 'formatted-aria';

      const body = document.createElement( 'div' );
      body.className = 'formatted-aria-body';

      attributes.forEach( attribute => {
        const chip = document.createElement( 'span' );
        chip.className = 'aria-chip';
        chip.textContent = `${attribute.name}: ${attribute.value}`;
        body.appendChild( chip );
      } );

      ariaContainer.appendChild( body );
      wrapper.appendChild( clone );
      wrapper.appendChild( ariaContainer );

      if ( insertionPoint ) {
        parent.insertBefore( wrapper, insertionPoint );
      }
      else {
        parent.appendChild( wrapper );
      }
    }

    /**
     * Performs post-recursion adjustments that require access to the source element's descendants (e.g. option state).
     *
     * @param {HTMLElement} sourceElement
     * @param {HTMLElement} clone
     */
    function finalizeFormattedElement( sourceElement, clone ) {
      const tagName = sourceElement.tagName.toLowerCase();

      if ( tagName === 'select' ) {
        clone.selectedIndex = sourceElement.selectedIndex;
        return;
      }

      if ( tagName === 'option' ) {
        if ( sourceElement.selected ) {
          clone.selected = true;
        }
        return;
      }

      if ( tagName === 'textarea' ) {
        clone.value = sourceElement.value || sourceElement.textContent || '';
      }
    }

    /**
     * Extracts the heading level if the element is a native HTML heading tag (h1-h6).
     *
     * @param {HTMLElement} element
     * @returns {number|null}
     */
    function getHeadingLevel( element ) {
      const tagName = element.tagName.toLowerCase();
      if ( /^h[1-6]$/.test( tagName ) ) {
        return Number( tagName.charAt( 1 ) );
      }

      return null;
    }

    /**
     * Determines whether an element exists purely for structure and should be flattened in the formatted view.
     *
     * @param {HTMLElement} element
     * @returns {boolean}
     */
    function isDecoratorElement( element ) {
      return DECORATOR_TAGS.has( element.tagName );
    }

    // --- Related group helpers

    /**
     * Derives a grouping key for related elements by removing the final descriptor token before the trailing numeric
     * path in an element ID. This keeps label/control/heading/description sets with matching scene-graph paths
     * visually connected in the formatted view. The resulting key is effectively the element's trail identifier in the
     * scenery scene graph, so every accessible piece produced by the same Node shares the same key.
     *
     * @param {HTMLElement} element
     * @returns {string|null}
     */
    function getRelatedElementGroupKey( element ) {
      if ( !element || !element.id ) {
        return null;
      }
      const tokens = element.id.split( '-' );
      if ( tokens.length < 3 ) {
        return null;
      }

      let numericStart = tokens.length;
      while ( numericStart > 0 && /^\d+$/.test( tokens[ numericStart - 1 ] ) ) {
        numericStart--;
      }

      if ( numericStart === tokens.length ) {
        return null;
      }

      const numericTokens = tokens.slice( numericStart );
      const descriptorIndex = numericStart - 1;
      if ( descriptorIndex < 0 ) {
        return null;
      }

      const baseTokens = tokens.slice( 0, descriptorIndex );
      if ( baseTokens.length === 0 ) {
        return null;
      }

      const basePrefix = baseTokens.join( '-' );
      const numericSuffix = numericTokens.join( '-' );
      return `${basePrefix}-${numericSuffix}`;
    }

    /**
     * Updates styling for a related group wrapper based on its member count.
     *
     * @param {{ wrapper: HTMLElement, elementCount: number }} groupInfo
     */
    function updateGroupWrapperState( groupInfo ) {
      if ( !groupInfo || !groupInfo.wrapper ) {
        return;
      }
      const hasMultiple = ( groupInfo.elementCount || 0 ) > 1;
      groupInfo.wrapper.classList.toggle( 'formatted-related-group--multi', hasMultiple );
    }

    /**
     * Toggles visual decoration (dashed borders) for a group wrapper based on whether it is grouping multiple elements
     * or carrying ARIA metadata.
     *
     * @param {{ wrapper: HTMLElement, elementCount: number, attributeCount: number }} groupInfo
     */
    function updateGroupWrapperDecoration( groupInfo ) {
      if ( !groupInfo || !groupInfo.wrapper ) {
        return;
      }
      // Only show the dashed boundary when we actually have multiple related nodes or ARIA chips to display.
      const hasGroupingDecoration = ( groupInfo.elementCount || 0 ) > 1 || ( groupInfo.attributeCount || 0 ) > 0;
      groupInfo.wrapper.classList.toggle( 'formatted-aria-block', hasGroupingDecoration );
    }

    /**
     * Returns whether the node should be counted as part of a related group for visual decoration.
     *
     * @param {Node} node
     * @param {string|null} groupKey
     * @returns {boolean}
     */
    function shouldCountGroupNode( node, groupKey ) {
      return !!( node &&
                 groupKey &&
                 node.nodeType === Node.ELEMENT_NODE &&
                 node.dataset &&
                 node.dataset.relatedGroupKey === groupKey &&
                 !( node instanceof HTMLElement && node.classList.contains( 'formatted-aria' ) ) );
    }

    /**
     * Appends a node to the appropriate location in a related group wrapper, ensuring ARIA details remain last.
     *
     * @param {{ wrapper: HTMLElement, ariaContainer: HTMLElement|null }} groupInfo
     * @param {HTMLElement} node
     */
    function addNodeToGroupWrapper( groupInfo, node ) {
      if ( !groupInfo || !node ) {
        return;
      }
      const wrapper = groupInfo.wrapper;
      if ( !wrapper || wrapper === node ) {
        return;
      }

      const memberCount = shouldCountGroupNode( node, groupInfo.groupKey ) ? 1 : 0;

      if ( wrapper.contains( node ) ) {
        if ( memberCount > 0 ) {
          groupInfo.elementCount += memberCount;
          updateGroupWrapperState( groupInfo );
          updateGroupWrapperDecoration( groupInfo );
        }
        return;
      }

      if ( node.contains( wrapper ) ) {
        const parent = node.parentNode;
        if ( parent ) {
          parent.insertBefore( wrapper, node );
        }
        else {
          return;
        }
      }

      const insertionPoint = groupInfo.ariaContainer;
      if ( insertionPoint ) {
        wrapper.insertBefore( node, insertionPoint );
      }
      else {
        wrapper.appendChild( node );
      }

      if ( memberCount > 0 ) {
        groupInfo.elementCount += memberCount;
        updateGroupWrapperState( groupInfo );
        updateGroupWrapperDecoration( groupInfo );
      }
    }

    /**
     * If a related group already exists for the key, moves the clone into it.
     *
     * @param {HTMLElement} clone
     * @param {string|null} groupKey
     */
    function attachCloneToExistingGroup( clone, groupKey ) {
      if ( !clone || !groupKey || !relatedGroupWrappers ) {
        return;
      }
      const groupInfo = relatedGroupWrappers.get( groupKey );
      if ( !groupInfo ) {
        return;
      }
      addNodeToGroupWrapper( groupInfo, clone );
    }

    /**
     * Ensures a wrapper exists for the supplied clone and group key, moving any already-rendered related elements
     * into the wrapper in document order.
     *
     * @param {HTMLElement} clone
     * @param {string|null} groupKey
     * @returns {{ wrapper: HTMLElement, ariaContainer: HTMLElement|null, ariaBody: HTMLElement|null, attributeCount: number, elementCount: number, groupKey: string|null }|null}
     */
    function ensureGroupWrapperForClone( clone, groupKey ) {
      if ( !clone || !groupKey || !relatedGroupWrappers ) {
        return null;
      }

      let groupInfo = relatedGroupWrappers.get( groupKey );
      if ( groupInfo ) {
        if ( !groupInfo.groupKey ) {
          groupInfo.groupKey = groupKey;
        }
        addNodeToGroupWrapper( groupInfo, clone );
        return groupInfo;
      }

      const parent = clone.parentNode;
      if ( !parent ) {
        return null;
      }

      const wrapper = document.createElement( 'div' );
      wrapper.className = 'formatted-related-group';
      parent.insertBefore( wrapper, clone );

      let elementCount = 0;
      const siblings = Array.from( parent.childNodes );
      siblings.forEach( node => {
        if ( node === wrapper ) {
          return;
        }
        if ( node.nodeType === Node.ELEMENT_NODE &&
             node.dataset &&
             node.dataset.relatedGroupKey === groupKey ) {
          wrapper.appendChild( node );
          if ( shouldCountGroupNode( node, groupKey ) ) {
            elementCount += 1;
          }
        }
      } );

      groupInfo = {
        wrapper: wrapper,
        ariaContainer: null,
        ariaBody: null,
        attributeCount: 0,
        elementCount: elementCount,
        groupKey: groupKey
      };
      relatedGroupWrappers.set( groupKey, groupInfo );
      updateGroupWrapperState( groupInfo );
      updateGroupWrapperDecoration( groupInfo );
      return groupInfo;
    }

    /**
     * Ensures the ARIA details container exists for a related group, creating it on demand.
     *
     * @param {{ wrapper: HTMLElement, ariaContainer: HTMLElement|null, ariaBody: HTMLElement|null, attributeCount: number, elementCount: number, groupKey: string|null }} groupInfo
     * @returns {HTMLElement|null}
     */
    function ensureGroupAriaContainer( groupInfo ) {
      if ( !groupInfo ) {
        return null;
      }
      if ( groupInfo.ariaContainer ) {
        return groupInfo.ariaBody;
      }

      const ariaContainer = document.createElement( 'div' );
      ariaContainer.className = 'formatted-aria';

      const body = document.createElement( 'div' );
      body.className = 'formatted-aria-body';
      ariaContainer.appendChild( body );

      groupInfo.wrapper.appendChild( ariaContainer );
      groupInfo.ariaContainer = ariaContainer;
      groupInfo.ariaBody = body;
      groupInfo.attributeCount = 0;
      return body;
    }

    /**
     * Renders a sanitized, code-like representation of the PDOM structure for development analysis.
     *
     * @param {HTMLElement} pdomRoot
     * @param {HTMLElement|null} container
     */
    function renderDevelopmentView( pdomRoot, container ) {
      if ( !container ) {
        return;
      }
      clearDevelopmentFocusHighlight();
      container.innerHTML = '';

      const wrapper = document.createElement( 'div' );
      wrapper.className = 'development-container';

      const workingCopy = pdomRoot.cloneNode( true );
      annotateDevelopmentClone( pdomRoot, workingCopy );
      sanitizeForDevelopmentView( workingCopy );

      developmentLineLookup = new Map();

      const topLevelElements = Array.from( workingCopy.children );
      topLevelElements.forEach( element => renderDevelopmentNode( element, wrapper, 0 ) );

      if ( wrapper.childNodes.length === 0 ) {
        wrapper.textContent = 'No accessible markup available.';
      }

      container.appendChild( wrapper );
      refreshDevelopmentFocusHighlight();
      maybePrintDevelopmentView( container );
    }

    /**
     * Logs the development view snapshot to the console when requested via query parameter.
     *
     * @param {HTMLElement|null} container
     */
    function maybePrintDevelopmentView( container ) {
      if ( !SHOULD_PRINT_DEVELOPMENT_VIEW || hasPrintedDevelopmentView ) {
        return;
      }
      const snapshot = buildDevelopmentViewSnapshot( container );
      if ( !snapshot ) {
        return;
      }
      console.log( `[A11y View] Development view snapshot:\n${snapshot}` );
      hasPrintedDevelopmentView = true;
    }

    /**
     * Builds a textual snapshot of the rendered development view lines.
     *
     * @param {HTMLElement|null} container
     * @returns {string}
     */
    function buildDevelopmentViewSnapshot( container ) {
      if ( !container ) {
        return '';
      }
      const lines = Array.from( container.querySelectorAll( '.development-line' ) );
      if ( lines.length === 0 ) {
        return '';
      }
      return lines
        .map( line => {
          const content = ( line.innerText || line.textContent || '' ).trim();
          if ( !content ) {
            return '';
          }
          const depth = getDevelopmentLineDepth( line );
          const indent = depth > 0 ? '  '.repeat( depth ) : '';
          return `${indent}${content}`;
        } )
        .filter( Boolean )
        .join( '\n' )
        .trim();
    }

    /**
     * Converts the inline padding on development view rows to a text indentation depth.
     *
     * @param {HTMLElement} line
     * @returns {number}
     */
    function getDevelopmentLineDepth( line ) {
      if ( !( line instanceof HTMLElement ) ) {
        return 0;
      }
      const paddingValue = line.style ? line.style.paddingLeft : '';
      if ( !paddingValue ) {
        return 0;
      }
      const numericPadding = parseFloat( paddingValue );
      if ( Number.isNaN( numericPadding ) ) {
        return 0;
      }
      return Math.max( 0, Math.round( numericPadding / DEVELOPMENT_INDENT_SIZE_EM ) );
    }

    /**
     * Copies source node metadata onto clone nodes so the development view can trace back to the live PDOM.
     *
     * @param {Node} sourceRoot
     * @param {Node} cloneRoot
     */
    function annotateDevelopmentClone( sourceRoot, cloneRoot ) {
      if ( !sourceRoot || !cloneRoot ) {
        return;
      }
      if ( sourceRoot.nodeType !== Node.ELEMENT_NODE || cloneRoot.nodeType !== Node.ELEMENT_NODE ) {
        return;
      }

      const sourceElements = [ sourceRoot, ...sourceRoot.getElementsByTagName( '*' ) ];
      const cloneElements = [ cloneRoot, ...cloneRoot.getElementsByTagName( '*' ) ];
      const count = Math.min( sourceElements.length, cloneElements.length );

      for ( let i = 0; i < count; i++ ) {
        const sourceElement = sourceElements[ i ];
        const cloneElement = cloneElements[ i ];
        if ( !sourceElement || !cloneElement ) {
          continue;
        }
        const id = generateDevelopmentSourceId( sourceElement );
        cloneElement[ DEVELOPMENT_SOURCE_ID_SYMBOL ] = id;
      }
    }

    /**
     * Generates or retrieves a stable ID used to associate development view lines with source elements.
     *
     * @param {HTMLElement} element
     * @returns {string|null}
     */
    function generateDevelopmentSourceId( element ) {
      if ( !element ) {
        return null;
      }
      let id = element[ DEVELOPMENT_SOURCE_ID_SYMBOL ];
      if ( !id ) {
        developmentSourceIdCounter += 1;
        id = `a11y-node-${developmentSourceIdCounter}`;
        element[ DEVELOPMENT_SOURCE_ID_SYMBOL ] = id;
      }
      return id;
    }

    /**
     * Tracks rendered development lines so they can be highlighted in response to focus changes.
     *
     * @param {string|null} sourceId
     * @param {HTMLElement} line
     */
    function registerDevelopmentLine( sourceId, line ) {
      if ( !sourceId || !line ) {
        return;
      }
      let lines = developmentLineLookup.get( sourceId );
      if ( !lines ) {
        lines = [];
        developmentLineLookup.set( sourceId, lines );
      }
      lines.push( line );
    }

    /**
     * Removes the visual highlight from any development view lines that are currently emphasized.
     */
    function clearDevelopmentFocusHighlight() {
      if ( developmentFocusLines.length === 0 ) {
        return;
      }
      developmentFocusLines.forEach( line => line.classList.remove( DEVELOPMENT_FOCUS_CLASS ) );
      developmentFocusLines = [];
    }

    /**
     * Highlights the development view lines that correspond to the provided source node ID.
     *
     * @param {string|null} sourceId
     */
    function applyDevelopmentFocusHighlight( sourceId ) {
      clearDevelopmentFocusHighlight();
      if ( !sourceId ) {
        return;
      }
      const lines = developmentLineLookup.get( sourceId );
      if ( !lines || lines.length === 0 ) {
        return;
      }
      lines.forEach( line => line.classList.add( DEVELOPMENT_FOCUS_CLASS ) );
      developmentFocusLines = lines.slice();
    }

    /**
     * Reapplies focus highlighting based on the iframe's currently focused element.
     */
    function refreshDevelopmentFocusHighlight() {
      if ( !currentFocusedElement ) {
        clearDevelopmentFocusHighlight();
        return;
      }
      const sourceId = currentFocusedElement[ DEVELOPMENT_SOURCE_ID_SYMBOL ];
      if ( !sourceId ) {
        clearDevelopmentFocusHighlight();
        return;
      }
      applyDevelopmentFocusHighlight( sourceId );
    }

    /**
     * Cleans and normalizes the cloned PDOM so that the development view focuses on semantic markup.
     *
     * @param {HTMLElement} root
     */
    function sanitizeForDevelopmentView( root ) {

      // Remove hidden elements entirely from the view.
      Array.from( root.querySelectorAll( '[hidden]' ) ).forEach( element => {
        if ( element.parentNode ) {
          element.parentNode.removeChild( element );
        }
      } );

      const walker = document.createTreeWalker( root, NodeFilter.SHOW_ELEMENT, null );
      while ( walker.nextNode() ) {
        sanitizeElement( walker.currentNode );
      }
    }

    /**
     * Removes non-essential attributes and masks sensitive references on a cloned element.
     *
     * @param {HTMLElement} element
     */
    function sanitizeElement( element ) {
      Array.from( element.attributes ).forEach( attribute => {
        const name = attribute.name;
        const value = attribute.value;

        if ( name === 'class' || name === 'style' || name.startsWith( 'data-' ) ) {
          element.removeAttribute( name );
          return;
        }

        if ( name === 'id' || name === 'hidden' ) {
          element.removeAttribute( name );
          return;
        }

        if ( name.startsWith( 'aria-' ) || DEVELOPMENT_ALLOWED_ATTRIBUTES.has( name ) ) {
          if ( ( name === 'aria-describedby' || name === 'aria-labelledby' || name === 'aria-controls' || name === 'aria-owns' || name === 'aria-activedescendant' || name === 'for' ) && value ) {

            // Show readable relationship targets in the development view too; fall back to placeholder for non-text nodes.
            element.setAttribute( name, formatRelationshipValue( value, element ) );
          }
          return;
        }

        element.removeAttribute( name );
      } );
    }

    /**
     * Renders a single DOM element (and its descendants) into the development view line-by-line.
     *
     * @param {HTMLElement} element
     * @param {HTMLElement} container
     * @param {number} depth
     */
    function renderDevelopmentNode( element, container, depth ) {
      const tagName = element.tagName.toLowerCase();
      const indent = `${depth * DEVELOPMENT_INDENT_SIZE_EM}em`;

      const openLine = document.createElement( 'div' );
      openLine.className = 'development-line';
      openLine.style.paddingLeft = indent;
      openLine.appendChild( createTagSpan( `<${tagName}` ) );

      const attributes = Array.from( element.attributes ).sort( ( a, b ) => a.name.localeCompare( b.name ) );
      attributes.forEach( attribute => appendAttributeTokens( openLine, attribute ) );

      const sourceId = element[ DEVELOPMENT_SOURCE_ID_SYMBOL ];
      if ( sourceId ) {
        openLine.dataset.sourceNodeId = sourceId;
        registerDevelopmentLine( sourceId, openLine );
      }

      if ( VOID_ELEMENTS.has( tagName ) ) {
        openLine.appendChild( createTagSpan( ' />' ) );
        container.appendChild( openLine );
        return;
      }

      const inlineTextContent = getCollapsedTextContent( element );
      if ( shouldRenderInlineElement( element, inlineTextContent ) ) {
        openLine.appendChild( createTagSpan( '>' ) );

        const textSpan = document.createElement( 'span' );
        textSpan.className = 'development-text-node';
        textSpan.textContent = inlineTextContent;
        openLine.appendChild( textSpan );

        openLine.appendChild( createTagSpan( `</${tagName}>` ) );
        container.appendChild( openLine );
        return;
      }

      openLine.appendChild( createTagSpan( '>' ) );
      container.appendChild( openLine );

      Array.from( element.childNodes ).forEach( node => {
        if ( node.nodeType === Node.ELEMENT_NODE ) {
          renderDevelopmentNode( node, container, depth + 1 );
        }
        else if ( node.nodeType === Node.TEXT_NODE ) {
          renderDevelopmentTextNode( node, container, depth );
        }
      } );

      const closeLine = document.createElement( 'div' );
      closeLine.className = 'development-line';
      closeLine.style.paddingLeft = indent;
      closeLine.appendChild( createTagSpan( `</${tagName}>` ) );
      if ( sourceId ) {
        closeLine.dataset.sourceNodeId = sourceId;
        registerDevelopmentLine( sourceId, closeLine );
      }
      container.appendChild( closeLine );
    }

    /**
     * Builds a span element styled as a markup tag for the development view.
     *
     * @param {string} text
     * @returns {HTMLSpanElement}
     */
    function createTagSpan( text ) {
      const span = document.createElement( 'span' );
      span.className = 'development-tag';
      span.textContent = text;
      return span;
    }

    /**
     * Appends styled attribute tokens (name/value) to the provided development line.
     *
     * @param {HTMLElement} line
     * @param {Attr} attribute
     */
    function appendAttributeTokens( line, attribute ) {
      line.appendChild( document.createTextNode( ' ' ) );

      const nameSpan = document.createElement( 'span' );
      nameSpan.className = 'development-attribute';
      nameSpan.textContent = attribute.name;
      line.appendChild( nameSpan );

      if ( attribute.value ) {
        const equalsSpan = document.createElement( 'span' );
        equalsSpan.className = 'development-tag';
        equalsSpan.textContent = '=';
        line.appendChild( equalsSpan );

        const valueSpan = document.createElement( 'span' );
        valueSpan.className = 'development-attribute-value';
        valueSpan.textContent = `"${attribute.value}"`;
        line.appendChild( valueSpan );
      }
    }

    /**
     * Renders a text node in the development view, collapsing whitespace for readability.
     *
     * @param {Text} node
     * @param {HTMLElement} container
     * @param {number} depth
     */
    function renderDevelopmentTextNode( node, container, depth ) {
      const content = node.textContent.replace( /\s+/g, ' ' ).trim();
      if ( !content ) {
        return;
      }

      const textLine = document.createElement( 'div' );
      textLine.className = 'development-line';
      textLine.style.paddingLeft = `${( depth + 1 ) * DEVELOPMENT_INDENT_SIZE_EM}em`;

      const span = document.createElement( 'span' );
      span.className = 'development-text-node';
      span.textContent = content;
      textLine.appendChild( span );
      container.appendChild( textLine );
    }

    /**
     * Returns the whitespace-collapsed text content of an element's immediate text children.
     *
     * @param {HTMLElement} element
     * @returns {string}
     */
    function getCollapsedTextContent( element ) {
      const text = Array.from( element.childNodes )
        .filter( node => node.nodeType === Node.TEXT_NODE )
        .map( node => node.textContent || '' )
        .join( ' ' )
        .replace( /\s+/g, ' ' )
        .trim();
      return text;
    }

    /**
     * Determines whether an element should be rendered inline (opening tag, text, closing tag on one line).
     *
     * @param {HTMLElement} element
     * @param {string} textContent
     * @returns {boolean}
     */
    function shouldRenderInlineElement( element, textContent ) {
      if ( element.childElementCount > 0 ) {
        return false;
      }
      if ( !textContent ) {
        return false;
      }
      if ( textContent.length > DEVELOPMENT_INLINE_TEXT_LIMIT ) {
        return false;
      }

      const tagName = element.tagName.toLowerCase();
      return INLINE_SINGLE_LINE_TAGS.has( tagName ) || element.childNodes.length === 1;
    }

    /**
     * Executes each registered renderer to populate the DOM view containers with up-to-date content.
     *
     * @param {HTMLElement} pdomRoot
     * @param {Object.<string, HTMLElement|null>} viewContainers
     * @param {Object.<string, Function>} renderers
     */
    function renderViews( pdomRoot, viewContainers, renderers ) {
      if ( !renderers ) {
        return;
      }

      // Make the live PDOM root available to relationship formatters while we render all views.
      RELATIONSHIP_LOOKUP_ROOT = pdomRoot ? pdomRoot.ownerDocument : null;
      try {
        const formattedRenderer = renderers[ VIEW_MODES.FORMATTED ];
        if ( typeof formattedRenderer === 'function' ) {
          formattedRenderer( pdomRoot, viewContainers[ VIEW_MODES.FORMATTED ] );
        }

        const developmentRenderer = renderers[ VIEW_MODES.DEVELOPMENT ];
        if ( typeof developmentRenderer === 'function' ) {
          developmentRenderer( pdomRoot, viewContainers[ VIEW_MODES.DEVELOPMENT ] );
        }

        const legacyRenderer = renderers[ VIEW_MODES.LEGACY ];
        if ( typeof legacyRenderer === 'function' ) {
          legacyRenderer( pdomRoot, viewContainers[ VIEW_MODES.LEGACY ] );
        }
      }
      finally {
        RELATIONSHIP_LOOKUP_ROOT = null;
      }
    }

    /**
     * Observes the PDOM for changes and throttles re-rendering of the various DOM views.
     *
     * @param {HTMLElement} pdomRoot
     * @param {Object.<string, HTMLElement|null>} viewContainers
     * @param {MutationObserverInit} mutationConfig
     * @param {Object.<string, Function>} renderers
     * @returns {Function} Function that triggers a re-render on demand.
     */
    function addPDOMObserver( pdomRoot, viewContainers, mutationConfig, renderers ) {
      let dirty = true;
      let renderTimeoutId = null;

      const scheduleRender = () => {
        if ( renderTimeoutId !== null ) {
          return;
        }
        renderTimeoutId = frameWindow.setTimeout( () => {
          renderViews( pdomRoot, viewContainers, renderers );
          dirty = false;
          renderTimeoutId = null;
        }, 10 );
      };

      const frameWindow = pdomRoot.ownerDocument.defaultView;
      frameWindow.setInterval( () => {
        if ( dirty ) {
          scheduleRender();
        }
      }, 300 );

      const domObserver = new MutationObserver( () => {
        dirty = true;
      } );

      domObserver.observe( pdomRoot, mutationConfig );
      scheduleRender();

      // Return a function that will trigger a re-render on demand.
      const invalidateView = () => {
        dirty = true;
      };

      // Some input changes do not trigger mutations, so listen for events explicitly.
      [ 'input', 'change' ].forEach( eventType => {
        pdomRoot.addEventListener( eventType, invalidateView );
      } );

      return invalidateView;
    }

    /**
     * Converts inline ARIA metadata into visible markup in the legacy view so the information is easy to inspect.
     *
     * @param {HTMLElement} rootNode - Root whose descendants will be processed.
     */
    function addInlineAttributesTHTML( rootNode ) {

      // all elements in the PDOM - a defensive copy since we may be adding new elements to the DOM
      const allElements = Array.prototype.slice.call( rootNode.getElementsByTagName( '*' ) );

      for ( let i = 0; i < allElements.length; i++ ) {
        const element = allElements[ i ];

        // this check works because PDOMInstance sets hidden on the entire subtree of PDOMInstances when not visible on
        // an accessible display rather than just the hidden ancestor
        if ( !element.hidden ) {
          if ( element.hasAttribute( 'aria-label' ) && element.innerHTML === '' ) {
            const ariaLabel = element.getAttribute( 'aria-label' );

            // remove the style
            element.removeAttribute( 'style' );

            if ( element.tagName.toLowerCase() === 'input' ) {
              if ( element.type === 'button' ) {

                // set the value of the input to be the same as the aria-label appears inside the button
                element.setAttribute( 'value', ariaLabel );
              }
              else {

                // add a special label element to appear before the input element
                const labelElement = document.createElement( 'label' );
                labelElement.textContent = ariaLabel;
                const parentElement = element.parentNode;
                parentElement.insertBefore( labelElement, parentElement.firstChild );
              }
            }
            else {

              // if not an input, then add it to the innerHTML of an element, without overriding what is already there.
              element.prepend( ariaLabel );
            }
          }

          IMPORTANT_ARIA_ATTRIBUTES.forEach( attributeDefinition => {
            const config = typeof attributeDefinition === 'string' ? { name: attributeDefinition } : attributeDefinition;
            const attributeName = config.name;
            const shouldDisplay = config.shouldDisplay;

            if ( element.hasAttribute( attributeName ) ) {
              const value = element.getAttribute( attributeName );

              if ( shouldDisplay && !shouldDisplay( value, element ) ) {
                return;
              }

              const displayValue = formatAriaValue( config, value, element );

              // add a new element to the DOM that displays the value of the attribute
              const valueElement = document.createElement( 'p' );

              // Assign a className so that we can avoid removing this specific styling when we present the PDOM copy
              valueElement.className = 'pdom-style';
              valueElement.style.opacity = 0.55;
              valueElement.style.display = 'inline-block';
              valueElement.style.paddingLeft = '1em';
              valueElement.textContent = `(${attributeName}: ${displayValue})`;

              // insert directly after the element that has the attribute. This handles the case if element is last, see https://stackoverflow.com/questions/4793604/how-to-insert-an-element-after-another-element-in-javascript-without-using-a-lib
              element.parentNode.insertBefore( valueElement, element.nextSibling );
            }
          } );
        }
      }
    }

    /**
     * Adds a mutation observer to mirror ARIA live region updates in the activity log UI.
     *
     * @param {HTMLElement} originalElement
     * @param {HTMLElement} listElement
     * @param {HTMLElement} alertContainer
     * @param {MutationObserverInit} mutationConfig
     */
    function addLiveObserver( originalElement, listElement, alertContainer, mutationConfig ) {
      if ( !originalElement || !listElement || !alertContainer ) {
        return;
      }
      const liveObserver = new MutationObserver( mutations => {
        const logged = new Set();
        mutations.forEach( mutation => {

          const target = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
          const live = target?.closest( '[aria-live], [role="alert"], [role="status"]' );
          if ( live && !logged.has( live ) && live.getAttribute( 'aria-live' ) !== 'off' &&
               ( mutation.addedNodes.length || mutation.type === 'characterData' ) ) {
            logged.add( live );
            const alertText = live.textContent.trim();
            const responseCategory = live.dataset.responseCategory?.toLowerCase() || 'other';
            const responseStyle = RESPONSE_TYPE_STYLES[ responseCategory ] || RESPONSE_TYPE_STYLES.other;

            // update the text content of the copied element to match the element in the iframe document
            // create a list item to add to the alert list
            if ( alertText.length > 0 ) {
              const listItem = document.createElement( 'li' );
              listItem.style.opacity = 1.0;
              listItem.classList.add( 'alert-log-item', responseStyle.className );
              const badge = document.createElement( 'span' );
              badge.classList.add( 'alert-log-badge' );
              badge.textContent = responseStyle.badge;
              const message = document.createElement( 'span' );
              message.classList.add( 'alert-log-message' );
              message.textContent = alertText;
              listItem.appendChild( badge );
              listItem.appendChild( message );
              if ( live.getAttribute( 'aria-live' ) === 'assertive' || live.getAttribute( 'role' ) === 'alert' ) {
                listItem.classList.add( 'assertive' );
              }

              listElement.appendChild( listItem );

              // Auto-scroll to bottom to show the newest messages
              alertContainer.scrollTop = alertContainer.scrollHeight;

              // Remove the oldest items from the list if we are over the limit.
              const overflow = listElement.children.length - ACTIVITY_LOG_LENGTH;
              for ( let i = 0; i < overflow; i++ ) {

                // remove the first child, which is the oldest
                listElement.removeChild( listElement.firstChild );
              }

            }
          }
        } );
      } );

      liveObserver.observe( originalElement, mutationConfig );
    }

    /**
     * Removes all alerts from the activity log container.
     *
     * @param {HTMLElement} listElement
     */
    function clearActivityLog( listElement ) {
      while ( listElement.firstChild ) {
        listElement.removeChild( listElement.lastChild );
      }
    }

    /**
     * Sets up the activity log clear button to remove all logged alerts on click.
     *
     * @param {HTMLElement|null} button
     * @param {HTMLElement|null} listElement
     */
    function initializeActivityLogButton( button, listElement ) {
      if ( !button || !listElement ) {
        return;
      }
      button.addEventListener( 'click', () => clearActivityLog( listElement ) );
    }

    /**
     * Subscribes to iframe load events, wiring DOM observers and view renderers once the sim is ready.
     *
     * @param {{ iframe: HTMLIFrameElement|null, alertList: HTMLElement|null, alertContainer: HTMLElement|null, clearActivityLogButton: HTMLElement|null, viewModeControls: HTMLElement|null, domCopyContainer: HTMLElement|null }} domRefs
     * @param {Object.<string, HTMLElement|null>} viewContainers
     * @param {Object.<string, Function>} renderers
     * @param {MutationObserverInit} mutationConfig
     */
    function connectSimulation( domRefs, viewContainers, renderers, mutationConfig ) {
      const split = document.getElementById( 'split' );
      split.oninput = () => document.body.style.setProperty( '--split', split.value + '%' );
      const status = document.getElementById( 'status' );
      const frame = domRefs.iframe;
      frame.addEventListener( 'load', () => {
        const doc = frame.contentDocument;
        if ( !doc ) {
          status.textContent = 'Cannot inspect this frame. Check the simulation origin and framing headers.';
          return;
        }
        if ( doc.URL === 'about:blank' ) { return; }

        // SceneryStack creates the PDOM asynchronously, sometimes after the start screen.
        const timer = doc.defaultView.setTimeout( () => {
          status.textContent = 'Waiting for accessible content. Start the simulation or check its console.';
        }, 12000 );
        const observer = new MutationObserver( findRoot );
        observer.observe( doc, { childList: true, subtree: true } );
        function findRoot() {
          const root = doc.querySelector( '.a11y-pdom-root' );
          if ( !root ) { return; }
          observer.disconnect();
          doc.defaultView.clearTimeout( timer );
          status.textContent = '';
          attach( root );
        }
        findRoot();
      } );
      const params = new URLSearchParams( location.search );
      params.delete( 'printA11yView' );
      frame.src = params.size ? '/?' + params : '/';

      function attach( PDOMRoot ) {
        const invalidateView = addPDOMObserver( PDOMRoot, viewContainers, mutationConfig, renderers );

        // HACK ALERT! When checkboxes become checked, they only set the checked attribute, which does not trigger a
        // mutation or input event. Therefore, we need to monkey-patch the checked property setter to notify us when it
        // changes so we can invalidate the formatted view and re-render immediately.
        // Note that this apparently doesn't work for keyboard input because with keyboard input, the checked
        // attribute is updated in browser-native code. So we need this code for mouse input and the input/change
        // listeners in addPDOMObserver for keyboard input.
        const frameWindow = PDOMRoot.ownerDocument.defaultView;
        if ( frameWindow && !frameWindow.__a11yViewCheckedPatched ) {

          // Grab the original getter/setter for HTMLInputElement.checked inside the iframe.
          const descriptor = Object.getOwnPropertyDescriptor( frameWindow.HTMLInputElement.prototype, 'checked' );
          if ( descriptor && descriptor.set && descriptor.get ) {
            const originalGet = descriptor.get;
            const originalSet = descriptor.set;

            Object.defineProperty( frameWindow.HTMLInputElement.prototype, 'checked', {
              configurable: descriptor.configurable,
              enumerable: descriptor.enumerable,
              get: originalGet,
              set( value ) {

                // Snapshot the current property value before delegating to the native setter.
                const previous = originalGet.call( this );

                // Let the browser perform the original state change.
                originalSet.call( this, value );

                // When the value actually flips, notify the formatted view so it can re-render immediately.
                if ( previous !== value ) {
                  invalidateView();
                }
              }
            } );

            // Remember that we’ve already patched this iframe so we don’t redefine the property on subsequent loads.
            frameWindow.__a11yViewCheckedPatched = true;
          }
        }

        const iframeDocument = PDOMRoot.ownerDocument;
        addLiveObserver( iframeDocument.body, domRefs.alertList, domRefs.alertContainer,
          { childList: true, characterData: true, subtree: true } );

        let previousElement = null;
        const handleIframeFocus = () => {
          if ( previousElement ) {
            previousElement.classList.remove( 'highlight' );
          }
          const activeElement = iframeDocument.activeElement;
          previousElement = activeElement;
          const isDocumentBody = activeElement === iframeDocument.body;
          if ( activeElement && !isDocumentBody && typeof activeElement.classList !== 'undefined' ) {
            activeElement.classList.add( 'highlight' );
          }
          currentFocusedElement = !isDocumentBody ? activeElement : null;
          refreshDevelopmentFocusHighlight();
        };

        iframeDocument.addEventListener( 'focusin', handleIframeFocus );
        handleIframeFocus();
      }
    }

    /**
     * Collects frequently accessed DOM nodes for later use.
     *
     * @returns {{ iframe: HTMLIFrameElement|null, alertList: HTMLElement|null, alertContainer: HTMLElement|null, clearActivityLogButton: HTMLElement|null, viewModeControls: HTMLElement|null, domCopyContainer: HTMLElement|null }}
     */
    function createDomReferences() {
      return {
        iframe: document.getElementById( 'iframe' ),
        alertList: document.getElementById( 'alert-list' ),
        alertContainer: document.getElementById( 'polite-element-container' ),
        clearActivityLogButton: document.getElementById( 'clear-activity-log-button' ),
        viewModeControls: document.getElementById( 'view-mode-controls' ),
        domCopyContainer: document.getElementById( 'dom-copy-container' )
      };
    }

    /**
     * Resolves the specific DOM view containers under the provided root element.
     *
     * @param {HTMLElement|null} root
     * @returns {{ formatted: HTMLElement|null, development: HTMLElement|null, legacy: HTMLElement|null }}
     */
    function createViewContainers( root ) {
      if ( !root ) {
        return {
          formatted: null,
          development: null,
          legacy: null
        };
      }

      return {
        formatted: root.querySelector( '[data-view="formatted"]' ),
        development: root.querySelector( '[data-view="development"]' ),
        legacy: root.querySelector( '[data-view="legacy"]' )
      };
    }

  } )();
