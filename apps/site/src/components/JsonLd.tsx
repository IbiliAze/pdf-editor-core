////////////////////////////////////////////////////////////////////////////////////?UTILS
import { serializeJsonLd } from '../seo';
////////////////////////////////////////////////////////////////////////////////////////??

/** Structured data for search engines, as Next's guide recommends: a plain script tag, made safe to embed. */
const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;

export default JsonLd;
