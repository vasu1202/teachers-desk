import { parseDocBlocks } from "./formattedBlocks";

/** Shows a prepared document with its tables drawn as real tables. */
export function FormattedText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`formatted-doc ${className}`}>
      {parseDocBlocks(text).map((block, index) =>
        block.kind === "text" ? (
          <pre key={index}>{block.lines.join("\n")}</pre>
        ) : (
          <div key={index} className="table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  {block.headers.map((header, column) => (
                    <th key={column}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((value, column) => (
                      <td key={column}>{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
    </div>
  );
}
