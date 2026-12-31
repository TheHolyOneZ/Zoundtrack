import { Button } from "@/components/ui";
import { Blocks } from "@/ext/Blocks";
import { useExtensions } from "@/ext/host";
import { go } from "@/lib/nav";
import { Empty, Page } from "./parts";

export function ExtPage({ id }: { id: string }) {
  const [ext, place] = id.split(" ");
  const page = useExtensions((s) => s.running[ext]?.pages.find((p) => p.id === place));
  return (
    <Page label={page?.title ?? "Extension"}>
      {() =>
        page ? (
          <>
            <h1 className="hero">{page.title}</h1>
            <div className="xb xb-page">
              <Blocks id={ext} blocks={page.blocks} />
            </div>
          </>
        ) : (
          <Empty title="This page belongs to an extension">
            <p>It is switched off, or it is still starting.</p>
            <Button onClick={() => go({ at: "extensions" })}>Open the extensions</Button>
          </Empty>
        )
      }
    </Page>
  );
}
